// What the Storyteller's device, the relay and the screens following a shared town say to each
// other over one WebSocket each (docs/model.md, The shared town). The relay is server/room.ts. It
// keeps the last of each thing it was sent so a screen that joins late is caught up, and never
// reads a view: the Storyteller's device builds every view from the spectators' allowlist, so
// what the relay holds is what the table may already see, plus each player's own token, which
// goes to the seat that claimed it alone.
//
// Pure, with no I/O, so the relay and the app share it.

// No 0 or O, 1, I or L: a code is read off a screen and typed on a phone.
export const townCodeAlphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const townCodeLength = 6

export const townCodePattern = new RegExp(`^[${townCodeAlphabet}]{${townCodeLength}}$`)

export const isTownCode = (code: string): boolean => townCodePattern.test(code)

// What someone typed, as a code: case, spaces and dashes don't matter.
export const normalizeTownCode = (typed: string): string => typed.toUpperCase().replace(/[^A-Z0-9]/g, '')

// The address a screen connects to, and the page a player opens.
export const townSocketPath = (code: string): string => `/api/town/${code}`
export const townPagePath = (code: string): string => `/town?code=${code}`

// From the Storyteller's device. `host` comes first on every connection: the first device to send
// it owns the room, and only the same secret can push to it again.
export type HostMessage =
  | { readonly t: 'host'; readonly secret: string }
  | { readonly t: 'script'; readonly script: unknown }
  | { readonly t: 'town'; readonly view: unknown }
  | { readonly t: 'own'; readonly seat: string; readonly token: unknown } // null takes it back
  | { readonly t: 'release'; readonly seat: string }
  | { readonly t: 'named'; readonly seat: string } // the name a player typed for this seat is recorded
  | { readonly t: 'close' }

// From a screen. `watch` comes first; `claim` asks for a seat, with a key the device keeps so a
// reload or a dropped connection gets the same seat back. Nothing gives a seat up: a device that
// could change seats could look at each token in turn, so only the Storyteller frees one.
// A player may type their name as they sit, the one thing a screen sends for the Storyteller's
// board: the relay keeps it for the seat until the Storyteller's device has recorded it.
export type ViewerMessage =
  | { readonly t: 'watch' }
  | { readonly t: 'claim'; readonly seat: string; readonly key: string; readonly name?: string }

// From the relay. `age` is how long ago the Storyteller's device sent the view, so a clock in it
// reads right on a screen that joined later.
export type RelayMessage =
  | { readonly t: 'script'; readonly script: unknown }
  | { readonly t: 'town'; readonly view: unknown; readonly age: number }
  | { readonly t: 'own'; readonly seat: string; readonly token: unknown; readonly age: number }
  | { readonly t: 'seat'; readonly seat: string | null } // the seat this screen now holds, or none
  | { readonly t: 'taken'; readonly seat: string } // another device holds it
  | { readonly t: 'held'; readonly seats: readonly string[] } // every seat a device holds, for a screen choosing its own
  | { readonly t: 'presence'; readonly watching: number; readonly seats: readonly TownSeat[] }
  | { readonly t: 'unknown' } // no town under this code
  | { readonly t: 'refused' } // the room belongs to another device
  | { readonly t: 'closed' } // the Storyteller stopped sharing

// A seat a screen holds, as the Storyteller's device is told: whether that screen is connected,
// and the name its player typed while it is still to be recorded.
export interface TownSeat {
  readonly seat: string
  readonly online: boolean
  readonly name?: string
}

// Limits the relay holds every message to, so one room cannot fill its storage.
export const townLimits = {
  seat: 40, // characters in a seat id
  name: 40, // characters in the name a player types
  key: 64, // characters in a secret or a player's key
  claims: 64, // seats held at once in one town, well past the largest board
  message: 4_000_000, // characters in one message, a custom script with its own art included
} as const

// A secret or key, from the platform's random source: it decides who may push to a room or hold
// a seat.
export const randomKey = (length = 32): string => {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = new Uint8Array(length)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('')
}

export const mintTownCode = (): string => {
  const bytes = new Uint8Array(townCodeLength)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, byte => townCodeAlphabet[byte % townCodeAlphabet.length]).join('')
}
