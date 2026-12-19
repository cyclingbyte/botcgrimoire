// The short script links' shelf (docs/model.md, Short script links): a script file deposited
// under a code, given back to whoever has the code, and forgotten ninety days after it was last
// opened. A deposit is a script file as the app exports it. Its embedded images are set aside as
// bytes under their SHA-256, so the same icon in ten scripts is kept once, and put back when the
// script is read.
//
// Pure but for the shelf it is handed, so a test runs it with a map and worker/index.ts with the
// Durable Object's SQLite.
import { isScriptCode, mintScriptCode, scriptShareLimits, sharedScriptLifetime } from '../src/store/scriptShareProtocol'
import type { SharedScriptReceipt } from '../src/store/scriptShareProtocol'
import { randomKey } from '../src/store/townProtocol'

export interface Art {
  readonly hash: string
  readonly type: string
  readonly bytes: Uint8Array
}

export interface ShelvedScript {
  readonly body: string // the file with each embedded image replaced by `art:N`
  readonly art: readonly string[] // the hash N stands for
  readonly keyHash: string
  readonly expires: number
  readonly size: number // what the deposit weighed, images included
}

export interface Shelf {
  script(code: string): ShelvedScript | undefined
  addScript(code: string, script: ShelvedScript): void
  addArt(art: Art): void // nothing when the shelf already has these bytes
  art(hash: string): Art | undefined
  extend(code: string, expires: number): void
  remove(code: string): void // with any image no other script uses
  expired(now: number): readonly string[]
  // What has been deposited on a day, and what the whole shelf weighs, for the limits below.
  deposited(day: number): { readonly count: number; readonly bytes: number }
  countDeposit(day: number, bytes: number): void
  weight(): number
}

export interface Library {
  readonly shelf: Shelf
  readonly now: () => number
}

// Beyond one person's use, the shelf as a whole stays inside what the host gives for free: a day
// takes so many deposits and bytes, and the shelf stops growing well before its storage is full.
export const libraryLimits = {
  dailyDeposits: 500,
  dailyBytes: 300_000_000,
  weight: 3_000_000_000,
} as const

const dayLength = 24 * 60 * 60 * 1000
export const purgeEvery = dayLength
const dayOf = (now: number) => Math.floor(now / dayLength)

export type Answer =
  | { readonly status: 200; readonly body: string }
  | { readonly status: 201; readonly receipt: SharedScriptReceipt }
  | { readonly status: 204 }
  | { readonly status: 400 | 403 | 404 | 413 | 503 }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const hex = (bytes: ArrayBuffer): string => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('')
const sha256 = async (bytes: Uint8Array | string): Promise<string> =>
  hex(await globalThis.crypto.subtle.digest('SHA-256', (typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes) as BufferSource))

// The image a file embeds, as the app writes one: a data address in base64. Its kind is read from
// its first bytes, never taken on the address's word, and only the three kinds a browser draws
// without running anything are kept.
const embedded = /^data:image\/([a-z]+);base64,([A-Za-z0-9+/]*={0,2})$/
const startsWith = (bytes: Uint8Array, start: readonly number[], at = 0) => start.every((byte, i) => bytes[at + i] === byte)
const kindOf = (bytes: Uint8Array): string | undefined =>
  startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ? 'png'
    : startsWith(bytes, [0xff, 0xd8, 0xff]) ? 'jpeg'
    : startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8) ? 'webp'
    : undefined

const placeholder = /^art:(\d+)$/
const deepest = 12

class Refused extends Error {}

// The file with its images set aside. Anything a script file would not hold is refused whole: the
// shelf is for scripts, not a place to leave any file.
const setAside = async (file: unknown): Promise<{ readonly body: string; readonly art: readonly Art[] }> => {
  if (!Array.isArray(file) || file.length > scriptShareLimits.items) throw new Refused()
  const named = file.filter(item => isRecord(item) && item.id === '_meta' && typeof item.name === 'string' && item.name !== '')
  if (named.length !== 1) throw new Refused()
  if (!file.every(item => typeof item === 'string' || (isRecord(item) && typeof item.id === 'string'))) throw new Refused()

  const art: Art[] = []
  const places = new Map<string, number>()
  const walk = async (value: unknown, depth: number): Promise<unknown> => {
    if (depth > deepest) throw new Refused()
    if (typeof value === 'string') {
      if (placeholder.test(value)) throw new Refused()
      if (!value.startsWith('data:')) return value
      const found = embedded.exec(value)
      if (!found) throw new Refused()
      let bytes: Uint8Array
      try {
        bytes = Uint8Array.from(atob(found[2]!), c => c.charCodeAt(0))
      } catch {
        throw new Refused()
      }
      const kind = kindOf(bytes)
      const said = found[1] === 'jpg' ? 'jpeg' : found[1]
      if (kind === undefined || kind !== said || bytes.length > scriptShareLimits.image) throw new Refused()
      const hash = await sha256(bytes)
      let place = places.get(hash)
      if (place === undefined) {
        if (art.length >= scriptShareLimits.images) throw new Refused()
        place = art.length
        places.set(hash, place)
        art.push({ hash, type: `image/${kind}`, bytes })
      }
      return `art:${place}`
    }
    if (Array.isArray(value)) {
      const out: unknown[] = []
      for (const each of value) out.push(await walk(each, depth + 1))
      return out
    }
    if (isRecord(value)) {
      const out: Record<string, unknown> = {}
      for (const [key, each] of Object.entries(value)) out[key] = await walk(each, depth + 1)
      return out
    }
    return value
  }
  const body = JSON.stringify(await walk(file, 0))
  if (body.length > scriptShareLimits.text) throw new Refused()
  return { body, art }
}

const base64 = (bytes: Uint8Array): string => {
  let binary = ''
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(binary)
}

// The file as it was deposited, each image back where it stood.
const putBack = (script: ShelvedScript, shelf: Shelf): string => {
  const images = script.art.map(hash => {
    const art = shelf.art(hash)
    return art ? `data:${art.type};base64,${base64(art.bytes)}` : undefined
  })
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') {
      const place = placeholder.exec(value)?.[1]
      return place === undefined ? value : images[Number(place)]
    }
    if (Array.isArray(value)) return value.map(walk)
    if (isRecord(value)) return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, walk(each)]))
    return value
  }
  return JSON.stringify(walk(JSON.parse(script.body)))
}

const live = ({ shelf, now }: Library, code: string): ShelvedScript | undefined => {
  if (!isScriptCode(code)) return undefined
  const script = shelf.script(code)
  return script && script.expires > now() ? script : undefined
}

// A script file comes in and a code goes out, with the key that deletes it. The key is the
// depositing device's alone, and the shelf keeps only its hash.
export const deposit = async (library: Library, text: string): Promise<Answer> => {
  const { shelf, now } = library
  if (text.length > scriptShareLimits.deposit) return { status: 413 }
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    return { status: 400 }
  }
  let aside: Awaited<ReturnType<typeof setAside>>
  try {
    aside = await setAside(file)
  } catch (error) {
    if (error instanceof Refused) return { status: 400 }
    throw error
  }
  const day = dayOf(now())
  const today = shelf.deposited(day)
  if (today.count >= libraryLimits.dailyDeposits || today.bytes + text.length > libraryLimits.dailyBytes
    || shelf.weight() > libraryLimits.weight) return { status: 503 }

  let code = mintScriptCode()
  for (let tries = 0; shelf.script(code) !== undefined; tries++) {
    if (tries === 5) return { status: 503 }
    code = mintScriptCode()
  }
  const key = randomKey()
  const expires = now() + sharedScriptLifetime
  for (const art of aside.art) shelf.addArt(art)
  shelf.addScript(code, { body: aside.body, art: aside.art.map(each => each.hash), keyHash: await sha256(key), expires, size: text.length })
  shelf.countDeposit(day, text.length)
  return { status: 201, receipt: { code, key, expires } }
}

// Opening a script keeps it: the wait starts again, written at most once a day so a popular
// script costs a read and nothing more.
const opened = (library: Library, code: string, script: ShelvedScript) => {
  const expires = library.now() + sharedScriptLifetime
  if (expires - script.expires >= dayLength) library.shelf.extend(code, expires)
}

export const read = (library: Library, code: string): Answer => {
  const script = live(library, code)
  if (!script) return { status: 404 }
  opened(library, code, script)
  return { status: 200, body: putBack(script, library.shelf) }
}

// Whether the code still names a script, asked by the device that shared it. It counts as an
// opening, so a link its author still looks at is not forgotten.
export const check = (library: Library, code: string): Answer => {
  const script = live(library, code)
  if (!script) return { status: 404 }
  opened(library, code, script)
  return { status: 204 }
}

export const remove = async (library: Library, code: string, key: string): Promise<Answer> => {
  const script = live(library, code)
  if (!script) return { status: 404 }
  if (await sha256(key) !== script.keyHash) return { status: 403 }
  library.shelf.remove(code)
  return { status: 204 }
}

// Once a day: every script nobody opened for ninety days goes, with the images only it used.
export const purge = ({ shelf, now }: Library): number => {
  const gone = shelf.expired(now())
  for (const code of gone) shelf.remove(code)
  return gone.length
}
