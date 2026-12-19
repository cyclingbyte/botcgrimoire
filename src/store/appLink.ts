// A link to the site that Android handed to the app: which page it asks for, and the script link
// waiting for the Scripts screen. That screen otherwise hears of a link from its address, which
// the router does not change in a way it can hear.
import { linkKey } from './scriptLink'
import { shortLinkKey } from './scriptShareProtocol'
import { siteOrigin } from './server'
import { isTownCode } from './townProtocol'

export type AppLink =
  | { readonly page: 'town'; readonly code: string }
  | { readonly page: 'scripts'; readonly fragment?: string }

// Nothing for any other address: only the site's own town and scripts pages open in the app.
export const readAppLink = (address: string): AppLink | undefined => {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return undefined
  }
  if (url.origin !== siteOrigin) return undefined
  if (url.pathname === '/town') {
    const code = url.searchParams.get('code')?.toUpperCase()
    return code !== undefined && isTownCode(code) ? { page: 'town', code } : undefined
  }
  if (url.pathname !== '/scripts') return undefined
  return url.hash.startsWith(shortLinkKey) || url.hash.startsWith(linkKey)
    ? { page: 'scripts', fragment: url.hash }
    : { page: 'scripts' }
}

let waiting: string | undefined
const listeners = new Set<() => void>()
const tell = () => { for (const listener of listeners) listener() }

export const offerScriptLink = (fragment: string): void => {
  waiting = fragment
  tell()
}
export const waitingScriptLink = (): string | undefined => waiting
export const takeScriptLink = (): void => {
  waiting = undefined
  tell()
}
export const watchScriptLink = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
