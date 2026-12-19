// What one caller may ask of the server. Counts live in memory and start over each window:
// nothing about a caller is written down.
import type { IncomingMessage } from 'node:http'

export const rateLimit = (most: number, now: () => number, per = 60_000): ((key: string) => boolean) => {
  let current = 0
  const counts = new Map<string, number>()
  return key => {
    const window = Math.floor(now() / per)
    if (window !== current) {
      current = window
      counts.clear()
    }
    const count = (counts.get(key) ?? 0) + 1
    counts.set(key, count)
    return count <= most
  }
}

// Behind the proxy every connection comes from the proxy, which adds the caller's address at the
// end of X-Forwarded-For. Anything before that is the caller's own word. Without a proxy the
// header is only the caller's word, so it is not read.
export const callerAddress = (request: IncomingMessage, trustProxy: boolean): string => {
  const forwarded = trustProxy ? [request.headers['x-forwarded-for']].flat().join(',').split(',').at(-1)?.trim() : undefined
  return networkOf(forwarded || request.socket.remoteAddress || 'unknown')
}

// One IPv6 caller usually holds a whole /64, so that is what is counted: its first four groups.
// An IPv4 address written the IPv6 way counts as itself.
export const networkOf = (address: string): string => {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
  if (mapped) return mapped[1]!
  if (!address.includes(':')) return address
  const [head = '', tail] = address.split('::')
  const before = head ? head.split(':') : []
  const after = tail ? tail.split(':') : []
  const groups = tail === undefined ? before : [...before, ...Array<string>(Math.max(0, 8 - before.length - after.length)).fill('0'), ...after]
  return `${groups.slice(0, 4).map(group => Number.parseInt(group, 16).toString(16)).join(':')}::/64`
}
