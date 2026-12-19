// A script's short link (docs/store.md, Script links): the app's side of depositing a
// script file with the site's server, reading one back by its code, and deleting it. With the
// shared town it is the only thing in the app that uses the network, and only when asked: the
// Storyteller opens Share on a script, or someone opens a link. A link from before, which carries
// the whole script in its address (scriptLink.ts), is still read and needs no server.
import type { SharedScriptReceipt } from './scriptShareProtocol'
import { sharedScriptLifetime, sharedScriptPath, sharedScriptsPath } from './scriptShareProtocol'
import { apiBase } from './server'

// Why a short link was not made: no network, a script past the size the server takes, the server
// taking no more for now, or a file it would not keep.
export type ShareFailure = 'offline' | 'tooLarge' | 'busy' | 'refused'

const answered = async (path: string, init: RequestInit): Promise<Response | undefined> => {
  try {
    return await fetch(`${apiBase()}${path}`, { ...init, cache: 'no-store' })
  } catch {
    return undefined
  }
}

const isReceipt = (value: unknown): value is SharedScriptReceipt => {
  const receipt = value as Partial<SharedScriptReceipt> | null
  return typeof receipt?.code === 'string' && typeof receipt.key === 'string' && typeof receipt.expires === 'number'
}

export const shareScript = async (file: string): Promise<SharedScriptReceipt | ShareFailure> => {
  const response = await answered(sharedScriptsPath, { method: 'POST', body: file, headers: { 'Content-Type': 'application/json' } })
  if (!response) return 'offline'
  if (response.status === 413) return 'tooLarge'
  if (response.status === 400) return 'refused'
  if (response.status !== 201) return 'busy'
  const receipt: unknown = await response.json().catch(() => undefined)
  return isReceipt(receipt) ? receipt : 'busy'
}

// The script file a code names, or why there is none: the code names nothing, or nothing any
// more; no network; or the server could not answer.
export const fetchSharedScript = async (code: string): Promise<{ readonly file: string } | 'gone' | 'offline' | 'failed'> => {
  const response = await answered(sharedScriptPath(code), { method: 'GET' })
  if (!response) return 'offline'
  if (response.status === 404) return 'gone'
  if (!response.ok) return 'failed'
  try {
    return { file: await response.text() }
  } catch {
    return 'offline'
  }
}

// True once the link is gone, whether this call deleted it or it had already been forgotten.
export const deleteSharedScript = async (link: SharedLink): Promise<boolean> => {
  const response = await answered(sharedScriptPath(link.code), { method: 'DELETE', headers: { Authorization: `Bearer ${link.key}` } })
  return response !== undefined && (response.status === 204 || response.status === 404)
}

// What the device keeps of each link it made: the code, the key that deletes it, and the script
// file's fingerprint, which is how the Share window finds the link of the script in front of it.
// An edited script has another fingerprint, and so gets a link of its own.
export interface SharedLink extends SharedScriptReceipt {
  readonly print: string
  readonly name: string // the script's, to tell the device's links apart
  readonly created: number
}

const linksKey = 'botcgrimoire-script-links'

const isLink = (value: unknown): value is SharedLink =>
  isReceipt(value) && typeof (value as Partial<SharedLink>).print === 'string' && typeof (value as Partial<SharedLink>).name === 'string'

export const readSharedLinks = (): readonly SharedLink[] => {
  try {
    const kept: unknown = JSON.parse(globalThis.localStorage?.getItem(linksKey) ?? '[]')
    return Array.isArray(kept) ? kept.filter(isLink) : []
  } catch {
    return []
  }
}

const writeSharedLinks = (links: readonly SharedLink[]) => {
  try {
    if (links.length === 0) globalThis.localStorage?.removeItem(linksKey)
    else globalThis.localStorage?.setItem(linksKey, JSON.stringify(links))
  } catch {
    // Private browsing can refuse storage; the link then lasts as long as the page shows it.
  }
}

export const rememberSharedLink = (link: SharedLink) => writeSharedLinks([...readSharedLinks().filter(each => each.code !== link.code), link])
export const forgetSharedLink = (code: string) => writeSharedLinks(readSharedLinks().filter(each => each.code !== code))

export const scriptPrint = async (file: string): Promise<string> => {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(file)))
  return Array.from(digest.subarray(0, 16), byte => byte.toString(16).padStart(2, '0')).join('')
}

// The link this device made for this very file, if the server still has it. Until its ninety days
// are up it does, so nothing is asked; past them it lives on only if someone opened it since, and
// the server says. Without an answer the link is shown: better a link that may have lapsed than
// losing the key to one that has not.
export const sharedLinkFor = async (print: string, now = Date.now()): Promise<SharedLink | undefined> => {
  const link = readSharedLinks().find(each => each.print === print)
  if (!link || link.expires > now) return link
  const response = await answered(sharedScriptPath(link.code), { method: 'HEAD' })
  if (response?.status === 404) {
    forgetSharedLink(link.code)
    return undefined
  }
  if (response?.status !== 204) return link
  const kept = { ...link, expires: now + sharedScriptLifetime }
  rememberSharedLink(kept)
  return kept
}

// The link Share shows for this file: the one this device already made, or a new one. A window
// can ask twice at once, so a deposit under way is waited on and never repeated.
const underway = new Map<string, Promise<SharedLink | ShareFailure>>()

export const linkForScript = async (file: string, name: string, now = Date.now()): Promise<SharedLink | ShareFailure> => {
  const print = await scriptPrint(file)
  const kept = await sharedLinkFor(print, now)
  if (kept) return kept
  let making = underway.get(print)
  if (!making) {
    making = shareScript(file).then((receipt): SharedLink | ShareFailure => {
      if (typeof receipt === 'string') return receipt
      const made: SharedLink = { ...receipt, print, name, created: now }
      rememberSharedLink(made)
      return made
    }).finally(() => underway.delete(print))
    underway.set(print, making)
  }
  return making
}

// Deleting a script's link takes with it the links this device made for the script before it was
// edited, which still give it as it was. True once the link itself is gone; an earlier one the
// server could not be asked about stays on the device's list for the next time.
export const deleteScriptLinks = async (link: SharedLink): Promise<boolean> => {
  const earlier = readSharedLinks().filter(each => each.name === link.name && each.code !== link.code)
  const gone = await Promise.all([link, ...earlier].map(async each => ({ code: each.code, gone: await deleteSharedScript(each) })))
  for (const each of gone) if (each.gone) forgetSharedLink(each.code)
  return gone[0]!.gone
}
