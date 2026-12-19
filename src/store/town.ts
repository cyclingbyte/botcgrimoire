// The shared town's connection, and what a device keeps about the towns it shares or follows
// (docs/store.md, The shared town). Sharing is the one thing in the app that uses the network,
// and only once the Storyteller asks for it: a game never waits on it, and losing the connection
// only stops the other screens following until it comes back.
import type { Alignment } from '../content'
import type { Event, Phase } from '../engine'
import { publicOrigin } from './server'
import type { HostMessage, RelayMessage, ViewerMessage } from './townProtocol'
import { mintTownCode, randomKey, townSocketPath } from './townProtocol'

export type TownStatus = 'connecting' | 'open' | 'offline'

export interface TownConnection {
  readonly send: (message: HostMessage | ViewerMessage) => void
  readonly close: () => void
}

// Answers after which trying again cannot help: the code names no town, the room is another
// device's, or the Storyteller stopped sharing.
const final = new Set<RelayMessage['t']>(['unknown', 'refused', 'closed'])
const longestWait = 15_000

// One socket to the relay, opened again after a drop with a growing wait, and at once when the
// page comes back into view or the device back online. `hello` is what every new socket says
// first, so the far end is caught up after each reconnection without anyone asking.
export const connectTown = (code: string, hello: () => readonly (HostMessage | ViewerMessage)[],
  onMessage: (message: RelayMessage) => void, onStatus: (status: TownStatus) => void): TownConnection => {
  let socket: WebSocket | undefined
  let stopped = false
  let wait = 1_000
  let retry: ReturnType<typeof setTimeout> | undefined
  const url = `${publicOrigin().replace(/^http/, 'ws')}${townSocketPath(code)}`

  const open = () => {
    if (stopped || (socket && socket.readyState <= WebSocket.OPEN)) return
    clearTimeout(retry)
    onStatus('connecting')
    const ws = new WebSocket(url)
    socket = ws
    ws.onopen = () => {
      wait = 1_000
      for (const message of hello()) ws.send(JSON.stringify(message))
      onStatus('open')
    }
    ws.onmessage = event => {
      let message: RelayMessage
      try { message = JSON.parse(String(event.data)) as RelayMessage } catch { return }
      if (final.has(message.t)) stopped = true
      onMessage(message)
    }
    ws.onclose = () => {
      if (socket !== ws) return
      socket = undefined
      if (stopped) return
      onStatus('offline')
      retry = setTimeout(open, wait)
      wait = Math.min(longestWait, wait * 2)
    }
  }
  const now = () => { if (!socket) open() }
  const visible = () => { if (document.visibilityState === 'visible') now() }
  window.addEventListener('online', now)
  document.addEventListener('visibilitychange', visible)
  open()

  return {
    send: message => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)) },
    close: () => {
      stopped = true
      clearTimeout(retry)
      window.removeEventListener('online', now)
      document.removeEventListener('visibilitychange', visible)
      socket?.close(1000)
      socket = undefined
    },
  }
}

// What a device keeps lives in local storage, like the open count (openBallot.ts): it is screen
// state, a few short strings, and nothing a saved game needs.
const read = <T>(key: string): T | undefined => {
  try {
    const text = globalThis.localStorage?.getItem(key)
    return text ? JSON.parse(text) as T : undefined
  } catch {
    return undefined
  }
}
const write = (key: string, value: unknown) => {
  try {
    if (value === undefined) globalThis.localStorage?.removeItem(key)
    else globalThis.localStorage?.setItem(key, JSON.stringify(value))
  } catch {
    // Private browsing can refuse storage; the town then lasts as long as the page.
  }
}

// The Storyteller's side: the code and secret of the town a game is shared as. Kept while it is
// shared, so a reload or the next day reopens the same town and the players' screens follow on.
export interface HostedTown {
  readonly code: string
  readonly secret: string
}

const hostKey = (game: string) => `botcgrimoire-town:${game}`
export const readHostedTown = (game: string): HostedTown | undefined => read<HostedTown>(hostKey(game))
export const startHostedTown = (game: string): HostedTown => {
  const town = { code: mintTownCode(), secret: randomKey() }
  write(hostKey(game), town)
  return town
}
export const forgetHostedTown = (game: string) => write(hostKey(game), undefined)
// Play again carries the town on to the next game, so the players' screens follow it there under
// the same code and the same link.
export const moveHostedTown = (from: string, to: string) => {
  const town = readHostedTown(from)
  if (!town) return
  write(hostKey(to), town)
  forgetHostedTown(from)
}

// A player's side: the key that holds their seat, the same for every town this device follows,
// and the seat they hold in each, or null once the screen chose only to watch, so a television is
// not asked for a seat again on every reload.
export const deviceKey = (): string => {
  const kept = read<string>('botcgrimoire-town-key')
  if (kept) return kept
  const key = randomKey()
  write('botcgrimoire-town-key', key)
  return key
}
const seatKey = (code: string) => `botcgrimoire-town-seat:${code}`
export const readHeldSeat = (code: string): string | null | undefined => read<string | null>(seatKey(code))
export const writeHeldSeat = (code: string, seat: string | null | undefined) => write(seatKey(code), seat)

// A player's own grimoire of one town: the Storyteller's edits as the player's screen makes them,
// on seats that follow the town, and what the town last showed, so the next town is told apart
// from the player's own edits. It stays on the device and is never sent.
export interface TownSeen {
  readonly seats: readonly {
    readonly id: string
    readonly name: string
    readonly dead: boolean
    readonly ghostVote: boolean
    readonly place?: { readonly x: number; readonly y: number }
    readonly character?: string // turned up for the whole table
    readonly alignment?: Alignment
  }[]
  readonly own?: { readonly id: string; readonly character: string; readonly alignment: Alignment }
  readonly night: number
  readonly status: Phase
}
export interface TownGrimoire {
  readonly log: readonly Event[]
  readonly seen?: TownSeen
  readonly game?: string // the Storyteller's game it follows: a town played again starts a clean one
}

const grimoireKey = (code: string) => `botcgrimoire-town-grimoire:${code}`
export const readTownGrimoire = (code: string): TownGrimoire => {
  const kept = read<TownGrimoire>(grimoireKey(code))
  return kept && Array.isArray(kept.log) ? kept : { log: [] }
}
export const writeTownGrimoire = (code: string, grimoire: TownGrimoire) => write(grimoireKey(code), grimoire.log.length > 0 ? grimoire : undefined)
