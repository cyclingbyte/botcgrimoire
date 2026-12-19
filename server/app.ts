// The site's server: the exported web app, and under /api/ the two things a Storyteller can send
// it. The shared town's relay is a WebSocket per screen (docs/model.md, The shared town), and
// the short script links keep deposited script files (docs/model.md, Short script links). It
// writes no access log.
import { mkdirSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createServer, STATUS_CODES } from 'node:http'
import path from 'node:path'
import type { Duplex } from 'node:stream'

import { isScriptCode, scriptShareLimits, sharedScriptsPath } from '../src/store/scriptShareProtocol'
import { isTownCode } from '../src/store/townProtocol'
import { openSite } from './files'
import type { Answer } from './library'
import { callerAddress, rateLimit } from './limits'
import { appOrigin, sameSite } from './origin'
import { openShelf } from './shelf'
import type { TownCaps } from './towns'
import { openTowns } from './towns'

export interface ServerOptions {
  readonly dist: string // the exported site
  readonly data: string // the folder holding the two databases
  readonly trustProxy?: boolean | undefined // read the caller's address from X-Forwarded-For
  readonly perMinute?: { readonly deposits?: number | undefined; readonly reads?: number | undefined } | undefined
  readonly caps?: Partial<TownCaps> | undefined
  readonly now?: (() => number) | undefined
  readonly pingEvery?: number | undefined
  readonly appCertificates?: readonly string[] | undefined // SHA-256 of the certificates that sign the Android app
}

const townAddress = /^\/api\/town\/([^/]+)$/
// Android reads this to let the app, signed with one of these certificates, open the site's links.
const appLinksPath = '/.well-known/assetlinks.json'
const appPackage = 'de.cyclingbyte.botcgrim'
const appLinks = (certificates: readonly string[]) => JSON.stringify([{
  relation: ['delegate_permission/common.handle_all_urls'],
  target: { namespace: 'android_app', package_name: appPackage, sha256_cert_fingerprints: certificates },
}])

// The address as the caller wrote it, on the host they asked for. Nothing for anything else.
const addressOf = (request: IncomingMessage): URL | undefined => {
  const target = request.url ?? ''
  if (!target.startsWith('/')) return undefined
  try {
    return new URL(`http://${request.headers.host ?? 'localhost'}${target}`)
  } catch {
    return undefined
  }
}

const answer = (response: ServerResponse, status: number, headers: Record<string, string> = {}, body?: string | Buffer) => {
  if (body !== undefined) headers['Content-Length'] = String(Buffer.byteLength(body))
  response.writeHead(status, headers)
  response.end(response.req.method === 'HEAD' ? undefined : body)
}
// Nothing under /api/ is for a cache: a deleted script is gone from the next request on.
const api = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
const plain = (response: ServerResponse, status: number, text: string) =>
  answer(response, status, { ...api, 'Content-Type': 'text/plain; charset=utf-8' }, text)

const shelved = (response: ServerResponse, result: Answer) => {
  const json = { ...api, 'Content-Type': 'application/json; charset=utf-8' }
  if (result.status === 200) answer(response, 200, json, result.body)
  else if (result.status === 201) answer(response, 201, json, JSON.stringify(result.receipt))
  else answer(response, result.status, { ...api })
}

// The body, read no further than the limit, whatever its sender said of its length.
const readBody = async (request: IncomingMessage, most: number): Promise<string | undefined> => {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > most) return undefined
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

// A turned-away upgrade, answered before the socket is closed.
const refuse = (socket: Duplex, status: number) => {
  // Closed for good once the answer is out, whether or not the caller ever closes its half.
  socket.once('finish', () => socket.destroy())
  socket.end(`HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
}

export const createSite = (options: ServerOptions) => {
  const now = options.now ?? Date.now
  const trustProxy = options.trustProxy ?? false
  mkdirSync(options.data, { recursive: true })
  const site = openSite(options.dist)
  const shelf = openShelf({ file: path.join(options.data, 'library.db'), now })
  const towns = openTowns({ file: path.join(options.data, 'towns.db'), now, caps: options.caps, pingEvery: options.pingEvery })
  // How often one address may deposit or delete a script, and read one, each minute.
  const deposits = rateLimit(options.perMinute?.deposits ?? 10, now)
  const reads = rateLimit(options.perMinute?.reads ?? 120, now)

  // A deposit, a read or a deletion of a short link's script.
  const scripts = async (request: IncomingMessage, response: ServerResponse, url: URL) => {
    const code = url.pathname === sharedScriptsPath ? undefined : url.pathname.slice(sharedScriptsPath.length + 1)
    const method = request.method ?? ''
    const known = code === undefined ? method === 'POST' : ['GET', 'HEAD', 'DELETE'].includes(method) && isScriptCode(code)
    if (!known) return plain(response, code === undefined || isScriptCode(code) ? 405 : 404, 'Not found')
    if (!sameSite(request.headers.origin, url)) return plain(response, 403, 'Forbidden')
    const limit = method === 'GET' || method === 'HEAD' ? reads : deposits
    if (!limit(callerAddress(request, trustProxy))) return plain(response, 429, 'Too many requests')
    if (code === undefined) {
      // A deposit says how long it is, as a browser's does, so one past the limit is never read.
      // The limit counts characters, and a character is at most a few bytes.
      const most = scriptShareLimits.deposit * 2
      const length = Number(request.headers['content-length'] ?? Number.NaN)
      if (!Number.isFinite(length)) return plain(response, 411, 'Length required')
      const body = length > most ? undefined : await readBody(request, most)
      if (body === undefined) return plain(response, 413, 'Too large')
      return shelved(response, await shelf.deposit(body))
    }
    if (method === 'DELETE') {
      const key = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1]
      return shelved(response, key === undefined ? { status: 403 } : await shelf.remove(code, key))
    }
    return shelved(response, method === 'HEAD' ? await shelf.check(code) : await shelf.read(code))
  }

  const route = async (request: IncomingMessage, response: ServerResponse) => {
    const url = addressOf(request)
    if (!url) return plain(response, 400, 'Bad request')
    if (url.pathname.startsWith('/api/')) {
      // The Android app asks from another origin, and its browser hands it an answer, an error
      // too, only when the answer names that origin.
      response.setHeader('Vary', 'Origin')
      if (request.headers.origin === appOrigin) response.setHeader('Access-Control-Allow-Origin', appOrigin)
      // What a browser asks before a deposit or a deletion from another origin.
      if (request.method === 'OPTIONS') {
        return answer(response, sameSite(request.headers.origin, url) ? 204 : 403, {
          'Access-Control-Allow-Methods': 'GET, HEAD, POST, DELETE',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '86400',
        })
      }
      // For the container's health check.
      if (url.pathname === '/api/health') return plain(response, 200, 'ok')
      if (url.pathname === sharedScriptsPath || url.pathname.startsWith(`${sharedScriptsPath}/`)) return scripts(request, response, url)
      const town = townAddress.exec(url.pathname)
      if (town && isTownCode(town[1]!)) return plain(response, 426, 'Expected a WebSocket')
      return plain(response, 404, 'Not found')
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return answer(response, 405, { Allow: 'GET, HEAD' })
    const certificates = options.appCertificates ?? []
    if (url.pathname === appLinksPath && certificates.length > 0) {
      return answer(response, 200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }, appLinks(certificates))
    }
    const served = site(url.pathname, url.search, request.headers['if-none-match'])
    answer(response, served.status, served.headers, served.body)
  }

  const server = createServer((request, response) => {
    route(request, response).catch((error: unknown) => {
      // A caller that went away mid-request lands here too.
      console.error('request:', error instanceof Error ? error.message : 'unknown error')
      if (response.headersSent) response.destroy()
      else plain(response, 500, 'Error')
    })
  })
  // Longer than a proxy keeps an idle connection, so it is the proxy that lets go.
  server.keepAliveTimeout = 100_000
  server.headersTimeout = 105_000
  server.requestTimeout = 120_000

  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => socket.destroy())
    const url = addressOf(request)
    const code = url ? townAddress.exec(url.pathname)?.[1] : undefined
    if (!url || !code || !isTownCode(code)) return refuse(socket, 404)
    if (!sameSite(request.headers.origin, url)) return refuse(socket, 403)
    if (!towns.upgrade(code, callerAddress(request, trustProxy), request, socket, head)) refuse(socket, 503)
  })

  return {
    server,
    towns,
    shelf,
    async close(): Promise<void> {
      const closed = new Promise<void>(resolve => server.close(() => resolve()))
      await towns.close()
      server.closeAllConnections()
      await closed
      await shelf.close()
    },
  }
}
