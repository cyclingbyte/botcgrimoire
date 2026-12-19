// The shared towns' sockets and storage around the relay in room.ts. Each town handles one thing
// at a time: the relay reads and then writes its seat claims, so two claims handled side by side
// could both win a seat. What a town keeps is in SQLite, so a restart keeps secrets and claims,
// and the screens reconnect by themselves.
import type { IncomingMessage } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import type { Duplex } from 'node:stream'
import { WebSocket, WebSocketServer } from 'ws'

import { townLimits } from '../src/store/townProtocol'
import type { Queue } from './queue'
import { queue } from './queue'
import type { Attachment, Room, RoomSocket } from './room'
import { departed, expire, receive } from './room'
import { rateLimit } from './limits'

// Bounds on what strangers can make the server hold. Sizes of kept text count characters.
export interface TownCaps {
  readonly towns: number // towns kept at once
  readonly newTownsPerHour: number // towns one address may open
  readonly sockets: number // open at once
  readonly socketsPerAddress: number // a whole table on one venue's Wi-Fi is one address
  readonly socketsPerTown: number
  readonly townKeys: number // things one town keeps: its secret, script, view, claims and own tokens
  readonly townBytes: number // characters one town may keep
  readonly keptBytes: number // characters all towns may keep together
  readonly backlog: number // bytes waiting to be read, over all sockets
}

export const townCaps: TownCaps = {
  towns: 500,
  newTownsPerHour: 30,
  sockets: 2_000,
  socketsPerAddress: 100,
  socketsPerTown: 100,
  townKeys: 2 * townLimits.claims,
  townBytes: 10_000_000,
  keptBytes: 500_000_000,
  backlog: 200_000_000,
}

export interface TownsOptions {
  readonly file: string
  readonly caps?: Partial<TownCaps> | undefined
  readonly now?: (() => number) | undefined
  readonly pingEvery?: number | undefined
  readonly sweepEvery?: number | undefined
}

interface Member extends RoomSocket {
  attachment: Attachment
  readonly ws: WebSocket
  readonly address: string
  alive: boolean // answered the last ping
  age: number // pings lived through
  gone: boolean // the server closed it: what it still had to say is dropped
}

interface Live {
  readonly members: Set<Member>
  readonly run: Queue
  waiting: number
}

// A frame's size is in bytes and the relay's limit in characters. What the app sends is nearly all
// one byte a character, and a frame is held in memory until it is whole.
const maxPayload = townLimits.message * 1.5
// A screen this far behind has stopped reading.
const maxBacklog = 24_000_000

// The town cannot take what was asked of it now: the screen is closed and may try again later.
class Full extends Error {}

// The message only: a town's contents never reach the log.
const report = (error: unknown) => console.error('town:', error instanceof Error ? error.message : 'unknown error')

export const openTowns = (options: TownsOptions) => {
  const caps = { ...townCaps, ...options.caps }
  const now = options.now ?? Date.now
  const db = new DatabaseSync(options.file)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('CREATE TABLE IF NOT EXISTS town (code TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (code, key))')
  db.exec('CREATE TABLE IF NOT EXISTS alarm (code TEXT PRIMARY KEY, at INTEGER NOT NULL)')
  const sql = {
    get: db.prepare('SELECT value FROM town WHERE code = ? AND key = ?'),
    put: db.prepare('INSERT INTO town (code, key, value) VALUES (?, ?, ?) ON CONFLICT (code, key) DO UPDATE SET value = excluded.value'),
    length: db.prepare('SELECT LENGTH(value) AS size FROM town WHERE code = ? AND key = ?'),
    drop: db.prepare('DELETE FROM town WHERE code = ? AND key = ?'),
    dropTown: db.prepare('DELETE FROM town WHERE code = ?'),
    held: db.prepare('SELECT code, COUNT(*) AS keys, SUM(LENGTH(value)) AS size FROM town GROUP BY code'),
    count: db.prepare("SELECT COUNT(*) AS towns FROM town WHERE key = 'secret'"),
    setAlarm: db.prepare('INSERT INTO alarm (code, at) VALUES (?, ?) ON CONFLICT (code) DO UPDATE SET at = excluded.at'),
    dropAlarm: db.prepare('DELETE FROM alarm WHERE code = ?'),
    alarm: db.prepare('SELECT at FROM alarm WHERE code = ?'),
    due: db.prepare('SELECT code FROM alarm WHERE at <= ?'),
  }

  // What each town keeps, counted as it changes rather than summed on every push.
  const held = new Map(sql.held.all().map(row => [row.code as string, { keys: Number(row.keys), size: Number(row.size) }]))
  let kept = [...held.values()].reduce((sum, town) => sum + town.size, 0)
  const rooms = new Map<string, Live>()
  const members = new Set<Member>()
  const addresses = new Map<string, number>()
  const openings = rateLimit(caps.newTownsPerHour, now, 3_600_000)
  let closing = false

  const count = (code: string, keys: number, size: number) => {
    const town = held.get(code) ?? { keys: 0, size: 0 }
    town.keys += keys
    town.size += size
    kept += size
    if (town.keys > 0) held.set(code, town)
    else held.delete(code)
  }
  const sizeOf = (code: string, key: string): number | undefined => {
    const row = sql.length.get(code, key)
    return row ? Number(row.size) : undefined
  }

  // `address` is who asked for this step, if anyone did.
  const room = (code: string, live: Live, address?: string): Room => ({
    storage: {
      get: async <T>(key: string) => {
        const row = sql.get.get(code, key)
        return row ? JSON.parse(row.value as string) as T : undefined
      },
      put: async (key, value) => {
        const text = JSON.stringify(value)
        const before = sizeOf(code, key)
        // A town is opened by the first secret it stores, and only here is it sure to be one.
        if (key === 'secret' && before === undefined
          && (Number(sql.count.get()!.towns) >= caps.towns || (address !== undefined && !openings(address)))) throw new Full('No room for another town')
        const grown = text.length - (before ?? 0)
        const town = held.get(code) ?? { keys: 0, size: 0 }
        if ((before === undefined && town.keys >= caps.townKeys) || town.size + grown > caps.townBytes || kept + grown > caps.keptBytes) throw new Full('A town is full')
        sql.put.run(code, key, text)
        count(code, before === undefined ? 1 : 0, grown)
      },
      delete: async key => {
        const before = sizeOf(code, key)
        if (before === undefined) return
        sql.drop.run(code, key)
        count(code, -1, -before)
      },
      deleteAll: async () => {
        sql.dropTown.run(code)
        sql.dropAlarm.run(code)
        const town = held.get(code)
        if (town) count(code, -town.keys, -town.size)
      },
      setAlarm: async at => { sql.setAlarm.run(code, at) },
    },
    sockets: () => [...live.members],
    now,
  })

  // Screens that stopped reading are ended, the furthest behind first, until what waits to be
  // sent fits again. Every message waiting is memory, whoever it is for.
  const shed = () => {
    const behind = [...members].filter(member => member.ws.bufferedAmount > 0).sort((a, b) => b.ws.bufferedAmount - a.ws.bufferedAmount)
    let waiting = behind.reduce((sum, member) => sum + member.ws.bufferedAmount, 0)
    for (const member of behind) {
      if (waiting <= caps.backlog) return
      waiting -= member.ws.bufferedAmount
      member.ws.terminate()
    }
  }

  // Takes a town's next step in turn. A town with no socket and nothing waiting is let go of.
  const inTurn = (code: string, step: (live: Live, room: Room) => Promise<void>, from?: Member) => {
    let live = rooms.get(code)
    if (!live) rooms.set(code, live = { members: new Set(), run: queue(), waiting: 0 })
    const town = live
    town.waiting++
    void town.run(() => step(town, room(code, town, from?.address))).catch((error: unknown) => {
      if (error instanceof Full) from?.close(1013, 'full')
      report(error)
    }).finally(() => {
      town.waiting--
      if (town.waiting === 0 && town.members.size === 0) rooms.delete(code)
    })
    return town
  }

  const server = new WebSocketServer({ noServer: true, clientTracking: false, maxPayload })

  const join = (code: string, address: string, ws: WebSocket) => {
    const member: Member = {
      ws,
      address,
      attachment: { role: 'pending' },
      alive: true,
      age: 0,
      gone: false,
      get open() { return ws.readyState === WebSocket.OPEN },
      attach(attachment) { member.attachment = attachment },
      send: text => {
        if (ws.readyState !== WebSocket.OPEN) return
        if (ws.bufferedAmount > maxBacklog) return ws.terminate()
        ws.send(text)
        // Only a screen that is not keeping up is worth counting everyone's backlog for.
        if (ws.bufferedAmount > 1_000_000) shed()
      },
      close: (status, reason) => {
        member.gone = true
        ws.close(status, reason)
      },
    }
    members.add(member)
    addresses.set(address, (addresses.get(address) ?? 0) + 1)
    // A broken frame or connection: ws closes the socket after this, and unheard it would end
    // the process.
    ws.on('error', () => {})
    ws.on('pong', () => { member.alive = true })
    const town = inTurn(code, async live => { live.members.add(member) })
    ws.on('message', (data, binary) => {
      if (binary || closing) return
      const text = data.toString()
      inTurn(code, async (_, at) => { if (!member.gone) await receive(at, member, text) }, member)
    })
    ws.on('close', () => {
      members.delete(member)
      const left = (addresses.get(address) ?? 1) - 1
      if (left > 0) addresses.set(address, left)
      else addresses.delete(address)
      if (closing) return
      inTurn(code, async (live, at) => {
        live.members.delete(member)
        await departed(at)
      })
    })
    return town
  }

  // Why a new socket is turned away, or nothing. It is said before the upgrade, so the app only
  // tries again later: any answer over the socket would be read as something about the town.
  const full = (code: string, address: string): boolean =>
    members.size >= caps.sockets
    || (addresses.get(address) ?? 0) >= caps.socketsPerAddress
    || (rooms.get(code)?.members.size ?? 0) >= caps.socketsPerTown
    || (!held.has(code) && held.size >= caps.towns)

  // A screen that stopped answering is gone, and so is one that never said who it is.
  const ping = setInterval(() => {
    for (const { members } of rooms.values()) {
      for (const member of members) {
        if (!member.alive || (member.attachment.role === 'pending' && member.age > 0)) {
          member.ws.terminate()
          continue
        }
        member.alive = false
        member.age++
        if (member.open) member.ws.ping()
      }
    }
  }, options.pingEvery ?? 30_000)

  // The towns nobody has pushed to for too long, those from before a restart included.
  const sweep = () => {
    let due
    try {
      due = sql.due.all(now())
    } catch (error) {
      return report(error)
    }
    for (const row of due) {
      const code = row.code as string
      inTurn(code, async (_, at) => {
        const set = sql.alarm.get(code)
        if (!set || Number(set.at) > now()) return
        sql.dropAlarm.run(code)
        await expire(at)
      })
    }
  }
  sweep()
  const sweeper = setInterval(sweep, options.sweepEvery ?? 60_000)

  return {
    upgrade(code: string, address: string, request: IncomingMessage, socket: Duplex, head: Buffer): boolean {
      if (closing || full(code, address)) return false
      server.handleUpgrade(request, socket, head, ws => { join(code, address, ws) })
      return true
    },
    sweep,
    async close(): Promise<void> {
      closing = true
      clearInterval(ping)
      clearInterval(sweeper)
      const live = [...rooms.values()]
      // Going away: the app opens a new socket.
      for (const { members } of live) for (const member of members) member.ws.close(1001, 'restart')
      await Promise.all(live.map(town => town.run(() => {})))
      for (const { members } of live) for (const member of members) member.ws.terminate()
      db.close()
    },
  }
}
