// What the app and the site's server agree on for a script's short link (docs/model.md, Short
// script links): the code, the addresses, and the limits a deposit is held to. The server keeps
// the script file under a code it mints, and gives it back to whoever has the link.
//
// Pure, with no I/O, so the server and the app share it.
import { townCodeAlphabet } from './townProtocol'

// Short enough for a small QR code, and long enough that nobody finds one by trying: 31 to the
// 8th is close to a million million codes.
export const scriptCodeLength = 8

const scriptCodePattern = new RegExp(`^[${townCodeAlphabet}]{${scriptCodeLength}}$`)

export const isScriptCode = (code: string): boolean => scriptCodePattern.test(code)

export const mintScriptCode = (): string => {
  const bytes = new Uint8Array(scriptCodeLength)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, byte => townCodeAlphabet[byte % townCodeAlphabet.length]).join('')
}

// The short link's place in an address: the scripts page, with the code in the fragment, so the
// page itself opens offline like any other and only the script waits on the network.
export const shortLinkKey = '#s='
export const shortLinkPath = (code: string): string => `/scripts${shortLinkKey}${code}`

// Where the server answers: a deposit goes to the first, a script is read or deleted at the second.
export const sharedScriptsPath = '/api/scripts'
export const sharedScriptPath = (code: string): string => `${sharedScriptsPath}/${code}`

// The code in a short link, wherever the link stands in what someone pasted or scanned. Nothing
// when the text holds no such link.
export const shortLinkCode = (text: string): string | undefined => {
  const code = /#s=([A-Za-z0-9]+)/.exec(text)?.[1]?.toUpperCase()
  return code !== undefined && isScriptCode(code) ? code : undefined
}

// A script is forgotten this long after it was last opened, and opening it starts the wait again.
export const sharedScriptLifetime = 90 * 24 * 60 * 60 * 1000

export const scriptShareLimits = {
  deposit: 3_000_000, // characters in a deposit, its embedded images included
  text: 256_000, // characters in the script once its images are set aside
  image: 500_000, // bytes in one image
  images: 120, // different images in one script
  items: 250, // characters in one script, `_meta` included
} as const

// What a deposit answers: the code, the key that deletes it, kept by the device that made it, and
// when the script is forgotten if nobody opens it.
export interface SharedScriptReceipt {
  readonly code: string
  readonly key: string
  readonly expires: number
}
