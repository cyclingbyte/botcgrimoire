// The exported site, read into memory once: every page, script and picture of dist/, served by
// the rules in its _redirects and _headers. An address is only ever looked up in that list, so
// no address can reach a file outside it.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const types: Readonly<Record<string, string>> = {
  css: 'text/css; charset=utf-8',
  html: 'text/html; charset=utf-8',
  ico: 'image/x-icon',
  jpg: 'image/jpeg',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  png: 'image/png',
  svg: 'image/svg+xml',
  ttf: 'font/ttf',
  txt: 'text/plain; charset=utf-8',
  webmanifest: 'application/manifest+json',
  webp: 'image/webp',
  woff2: 'font/woff2',
  xml: 'application/xml',
}

interface File {
  readonly body: Buffer
  readonly type: string
  readonly etag: string
}

interface Redirect {
  readonly from: RegExp
  readonly names: readonly string[]
  readonly to: string
  readonly status: number
}

// `set` of undefined takes a header an earlier rule set away again.
interface HeaderRule {
  readonly path: RegExp
  readonly headers: (readonly [name: string, set: string | undefined])[]
}

export interface Served {
  readonly status: number
  readonly headers: Record<string, string>
  readonly body?: Buffer | undefined
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const lines = (text: string) => text.split('\n').filter(line => line.trim() !== '' && !line.trim().startsWith('#'))

// `/from /to status`, where `:name` stands for one segment of the address.
const readRedirects = (text: string): readonly Redirect[] => lines(text).map(line => {
  const [from = '', to = '', status = '302'] = line.trim().split(/\s+/)
  const names: string[] = []
  const pattern = from.split('/').map(part => part.startsWith(':') ? (names.push(part), '([^/]+)') : escaped(part)).join('/')
  return { from: new RegExp(`^${pattern}$`), names, to, status: Number(status) }
})

// An address, or one ending in `*`, then its headers indented; `! Name` takes one away.
const readHeaders = (text: string): readonly HeaderRule[] => {
  const rules: HeaderRule[] = []
  for (const line of lines(text)) {
    if (!/^\s/.test(line)) {
      rules.push({ path: new RegExp(`^${line.trim().split('*').map(escaped).join('.*')}$`), headers: [] })
      continue
    }
    const header = line.trim()
    const colon = header.indexOf(':')
    rules.at(-1)?.headers.push(header.startsWith('!') ? [header.slice(1).trim(), undefined] : [header.slice(0, colon).trim(), header.slice(colon + 1).trim()])
  }
  return rules
}

export const openSite = (root: string) => {
  const files = new Map<string, File>()
  let redirects: readonly Redirect[] = []
  let rules: readonly HeaderRule[] = []
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const location = path.join(entry.parentPath, entry.name)
    const name = `/${path.relative(root, location).split(path.sep).join('/')}`
    const body = readFileSync(location)
    // The two rule files steer the server and are not part of the site.
    if (name === '/_redirects') redirects = readRedirects(body.toString())
    else if (name === '/_headers') rules = readHeaders(body.toString())
    else files.set(name, {
      body,
      type: types[path.extname(name).slice(1)] ?? 'application/octet-stream',
      etag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 27)}"`,
    })
  }

  const headersFor = (address: string): Record<string, string> => {
    const headers = new Map<string, string>()
    for (const rule of rules) {
      if (!rule.path.test(address)) continue
      for (const [name, value] of rule.headers) {
        if (value === undefined) headers.delete(name)
        else headers.set(name, value)
      }
    }
    return Object.fromEntries(headers)
  }

  return (address: string, search: string, ifNoneMatch: string | undefined): Served => {
    const headers = headersFor(address)
    const redirect = (status: number, to: string): Served => ({ status, headers: { ...headers, Location: to + search } })
    const send = (file: File): Served => {
      const own = { ...headers, 'Content-Type': file.type, ETag: file.etag }
      return ifNoneMatch?.split(',').some(tag => tag.trim().replace(/^W\//, '') === file.etag)
        ? { status: 304, headers: own }
        : { status: 200, headers: own, body: file.body }
    }
    const missing = (): Served => {
      const page = files.get('/404.html')
      // Whatever the address's rules say, a file that is missing now may be there after the next
      // release, and must not be remembered as missing.
      return { status: 404, headers: { ...headers, 'Cache-Control': 'no-cache', 'Content-Type': page?.type ?? 'text/plain' }, body: page?.body }
    }

    // A rewrite serves another file under the address asked for.
    let target = address
    for (const rule of redirects) {
      const found = rule.from.exec(address)
      if (!found) continue
      const to = rule.names.reduce((out, name, i) => out.replace(name, () => found[i + 1]!), rule.to)
      if (rule.status !== 200) return redirect(rule.status, to)
      target = to
      break
    }

    let wanted: string
    try {
      wanted = decodeURIComponent(target)
    } catch {
      return missing()
    }
    const exact = files.get(wanted)
    if (exact) return send(exact)
    // A page is asked for without .html, and with no slash after it.
    const slash = wanted.endsWith('/')
    const bare = slash ? wanted.slice(0, -1) : wanted
    const page = bare === '' ? undefined : files.get(`${bare}.html`)
    const index = files.get(`${bare}/index.html`)
    if (page) return slash ? redirect(307, target.slice(0, -1)) : send(page)
    if (index) return slash ? send(index) : redirect(307, `${target}/`)
    return missing()
  }
}
