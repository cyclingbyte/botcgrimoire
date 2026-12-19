// The site's Worker. Cloudflare serves the static export itself; only /api/* runs this
// script (wrangler.jsonc), and two things live there. The shared town's relay: a WebSocket per
// screen, held by a Durable Object per town code (docs/model.md, The shared town). The short
// script links' shelf: one Durable Object that keeps deposited script files in its SQLite
// (docs/model.md, Short script links).
import { DurableObject } from 'cloudflare:workers'

import { isScriptCode, scriptShareLimits, sharedScriptsPath } from '../src/store/scriptShareProtocol'
import { isTownCode } from '../src/store/townProtocol'
import type { Answer, Art, Library as Shelves, Shelf, ShelvedScript } from './library'
import { check, deposit, purge, purgeEvery, read, remove } from './library'
import { sameSite } from './origin'
import type { Attachment, Room, RoomSocket } from './room'
import { departed, expire, receive } from './room'

interface Env {
  readonly ASSETS: { fetch(request: Request): Promise<Response> }
  readonly TOWNS: DurableObjectNamespace
  readonly LIBRARY: DurableObjectNamespace
  // Absent where the host gives no rate limiting, such as a local server: the shelf's own daily
  // limits still hold.
  readonly DEPOSITS?: RateLimit
  readonly READS?: RateLimit
}

const plain = (status: number, text: string) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })

// A deposit, a read or a deletion of a short link's script. One address may ask only so often a
// minute, counted by the host and never kept here.
const scripts = async (request: Request, env: Env, url: URL): Promise<Response> => {
  const code = url.pathname === sharedScriptsPath ? undefined : url.pathname.slice(sharedScriptsPath.length + 1)
  const method = request.method
  const known = code === undefined ? method === 'POST' : ['GET', 'HEAD', 'DELETE'].includes(method) && isScriptCode(code)
  if (!known) return plain(code === undefined || isScriptCode(code) ? 405 : 404, 'Not found')
  if (!sameSite(request, url)) return plain(403, 'Forbidden')
  const from = request.headers.get('CF-Connecting-IP') ?? 'local'
  const limit = method === 'GET' || method === 'HEAD' ? env.READS : env.DEPOSITS
  if (limit && !(await limit.limit({ key: from })).success) return plain(429, 'Too many requests')
  // A deposit says how long it is, as a browser's does, so one past the limit is never read. The
  // limit counts characters, and a character is at most a few bytes.
  if (method === 'POST') {
    const length = Number(request.headers.get('Content-Length') ?? Number.NaN)
    if (!Number.isFinite(length)) return plain(411, 'Length required')
    if (length > scriptShareLimits.deposit * 2) return plain(413, 'Too large')
  }
  return env.LIBRARY.get(env.LIBRARY.idFromName('library')).fetch(request)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const town = /^\/api\/town\/([^/]+)$/.exec(url.pathname)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (url.pathname === sharedScriptsPath || url.pathname.startsWith(`${sharedScriptsPath}/`)) return scripts(request, env, url)
    if (!town || !isTownCode(town[1]!)) return new Response('Not found', { status: 404 })
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 })
    if (!sameSite(request, url)) return new Response('Forbidden', { status: 403 })
    return env.TOWNS.get(env.TOWNS.idFromName(town[1]!)).fetch(request)
  },
}

// One town. Its sockets use the hibernation API, so a quiet evening costs no running time: each
// socket's role rides on it as its attachment, and what the room keeps is in storage.
export class Town extends DurableObject<Env> {
  private room(): Room {
    return {
      storage: {
        get: key => this.ctx.storage.get(key),
        put: (key, value) => this.ctx.storage.put(key, value),
        delete: key => this.ctx.storage.delete(key),
        deleteAll: () => this.ctx.storage.deleteAll(),
        setAlarm: at => this.ctx.storage.setAlarm(at),
      },
      sockets: () => this.ctx.getWebSockets().map(wrap),
      now: () => Date.now(),
    }
  }

  override async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket]
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ role: 'pending' } satisfies Attachment)
    return new Response(null, { status: 101, webSocket: client })
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string') return
    await receive(this.room(), wrap(ws), message)
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try { ws.close(code === 1005 ? 1000 : code, 'bye') } catch { /* already closed */ }
    await departed(this.room())
  }

  override async webSocketError(): Promise<void> {
    await departed(this.room())
  }

  override async alarm(): Promise<void> {
    await expire(this.room())
  }
}

// A socket that is closing still shows in the list while its close is handled, so it counts as
// gone from then on.
const open = 1
const wrap = (ws: WebSocket): RoomSocket => ({
  get attachment() { return (ws.deserializeAttachment() as Attachment | null) ?? { role: 'pending' } },
  get open() { return ws.readyState === open },
  attach: attachment => ws.serializeAttachment(attachment),
  send: text => { try { ws.send(text) } catch { /* gone meanwhile */ } },
  close: (code, reason) => { try { ws.close(code, reason) } catch { /* already closed */ } },
})

// Every short link's script, in this one object's SQLite: the files, their images once each under
// their hash, which script uses which, and what each day took in. A row is small, so a read costs
// little, and the daily purge is one query on the expiry index.
export class Library extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    const sql = ctx.storage.sql
    sql.exec(`CREATE TABLE IF NOT EXISTS scripts (code TEXT PRIMARY KEY, body TEXT NOT NULL, key_hash TEXT NOT NULL,
      created INTEGER NOT NULL, expires INTEGER NOT NULL, size INTEGER NOT NULL)`)
    sql.exec('CREATE INDEX IF NOT EXISTS scripts_expires ON scripts (expires)')
    sql.exec('CREATE TABLE IF NOT EXISTS art (hash TEXT PRIMARY KEY, type TEXT NOT NULL, bytes BLOB NOT NULL)')
    sql.exec('CREATE TABLE IF NOT EXISTS script_art (code TEXT NOT NULL, place INTEGER NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (code, place))')
    sql.exec('CREATE INDEX IF NOT EXISTS script_art_hash ON script_art (hash)')
    sql.exec('CREATE TABLE IF NOT EXISTS deposits (day INTEGER PRIMARY KEY, count INTEGER NOT NULL, bytes INTEGER NOT NULL)')
  }

  private shelf(): Shelf {
    const sql = this.ctx.storage.sql
    return {
      script: code => {
        const row = sql.exec<{ body: string; key_hash: string; expires: number; size: number }>(
          'SELECT body, key_hash, expires, size FROM scripts WHERE code = ?', code).toArray()[0]
        if (!row) return undefined
        const art = sql.exec<{ hash: string }>('SELECT hash FROM script_art WHERE code = ? ORDER BY place', code).toArray().map(each => each.hash)
        return { body: row.body, art, keyHash: row.key_hash, expires: row.expires, size: row.size } satisfies ShelvedScript
      },
      addScript: (code, script) => {
        sql.exec('INSERT INTO scripts (code, body, key_hash, created, expires, size) VALUES (?, ?, ?, ?, ?, ?)',
          code, script.body, script.keyHash, Date.now(), script.expires, script.size)
        script.art.forEach((hash, place) => sql.exec('INSERT INTO script_art (code, place, hash) VALUES (?, ?, ?)', code, place, hash))
      },
      addArt: art => {
        sql.exec('INSERT OR IGNORE INTO art (hash, type, bytes) VALUES (?, ?, ?)', art.hash, art.type, art.bytes.slice().buffer)
      },
      art: hash => {
        const row = sql.exec<{ type: string; bytes: ArrayBuffer }>('SELECT type, bytes FROM art WHERE hash = ?', hash).toArray()[0]
        return row ? { hash, type: row.type, bytes: new Uint8Array(row.bytes) } satisfies Art : undefined
      },
      extend: (code, expires) => { sql.exec('UPDATE scripts SET expires = ? WHERE code = ?', expires, code) },
      remove: code => {
        const used = sql.exec<{ hash: string }>('SELECT hash FROM script_art WHERE code = ?', code).toArray()
        sql.exec('DELETE FROM script_art WHERE code = ?', code)
        sql.exec('DELETE FROM scripts WHERE code = ?', code)
        for (const { hash } of used) sql.exec('DELETE FROM art WHERE hash = ? AND NOT EXISTS (SELECT 1 FROM script_art WHERE hash = ?)', hash, hash)
      },
      expired: now => sql.exec<{ code: string }>('SELECT code FROM scripts WHERE expires <= ? LIMIT 500', now).toArray().map(each => each.code),
      deposited: day => sql.exec<{ count: number; bytes: number }>('SELECT count, bytes FROM deposits WHERE day = ?', day).toArray()[0] ?? { count: 0, bytes: 0 },
      countDeposit: (day, bytes) => {
        sql.exec('INSERT INTO deposits (day, count, bytes) VALUES (?, 1, ?) ON CONFLICT (day) DO UPDATE SET count = count + 1, bytes = bytes + excluded.bytes', day, bytes)
        sql.exec('DELETE FROM deposits WHERE day < ?', day)
      },
      weight: () => sql.databaseSize,
    }
  }

  private library(): Shelves {
    return { shelf: this.shelf(), now: () => Date.now() }
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const code = url.pathname.slice(sharedScriptsPath.length + 1)
    const library = this.library()
    if (request.method === 'POST') {
      const answer = await deposit(library, await request.text())
      // The purge runs a day after the first deposit, then daily while anything is kept.
      if (answer.status === 201 && await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + purgeEvery)
      return respond(answer)
    }
    if (request.method === 'DELETE') {
      const key = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1]
      return respond(key === undefined ? { status: 403 } : await remove(library, code, key))
    }
    return respond(request.method === 'HEAD' ? check(library, code) : read(library, code))
  }

  override async alarm(): Promise<void> {
    purge(this.library())
    const kept = this.ctx.storage.sql.exec<{ kept: number }>('SELECT COUNT(*) AS kept FROM scripts').toArray()[0]?.kept ?? 0
    if (kept > 0) await this.ctx.storage.setAlarm(Date.now() + purgeEvery)
  }
}

// Nothing here is for a cache: a deleted script is gone from the next request on.
const respond = (answer: Answer): Response => {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  if (answer.status === 200) return new Response(answer.body, { status: 200, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } })
  if (answer.status === 201) return Response.json(answer.receipt, { status: 201, headers })
  return new Response(null, { status: answer.status, headers })
}
