import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request as httpRequest } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { WebSocket } from 'ws'

import { townLimits } from '../src/store/townProtocol'
import { createSite } from './app'
import type { ServerOptions } from './app'
import { libraryLimits } from './library'
import { networkOf } from './limits'
import { idleLifetime } from './room'

// The real server on a port of its own, over a small export with the site's own rule files.
const folder = mkdtempSync(path.join(tmpdir(), 'botc-server-'))
const dist = path.join(folder, 'dist')
const pages: Readonly<Record<string, string>> = {
  'index.html': 'home', '404.html': 'not found', 'sw.js': 'worker', 'settings.html': 'settings',
  'history.html': 'history', 'history/_.html': 'one record', 'game/_.html': 'board', 'game/_/history.html': 'replay',
  'assets/art.webp': 'art', '_expo/static/js/entry.js': 'code',
}
for (const [name, text] of Object.entries(pages)) {
  mkdirSync(path.dirname(path.join(dist, name)), { recursive: true })
  writeFileSync(path.join(dist, name), text)
}
for (const rules of ['_headers', '_redirects']) writeFileSync(path.join(dist, rules), readFileSync(path.join(__dirname, '../public', rules)))
writeFileSync(path.join(folder, 'secret.txt'), 'outside')

const running: { close: () => Promise<void> }[] = []
const sockets: WebSocket[] = []
let runs = 0

const start = async (options: Partial<ServerOptions> = {}) => {
  const site = createSite({ dist, data: path.join(folder, `data-${++runs}`), ...options })
  await new Promise<void>(resolve => site.server.listen(0, '127.0.0.1', resolve))
  running.push(site)
  const host = `127.0.0.1:${(site.server.address() as AddressInfo).port}`
  const get = (address: string, init: RequestInit = {}) => fetch(`http://${host}${address}`, { redirect: 'manual', ...init })
  return { site, host, get }
}

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.terminate()
  for (const site of running.splice(0)) await site.close()
})
afterAll(() => rmSync(folder, { recursive: true, force: true }))

// A screen: what it hears waits in a list until a test asks for that kind of message.
const open = async (host: string, code = 'ABCDEF', headers: Record<string, string> = {}) => {
  const socket = new WebSocket(`ws://${host}/api/town/${code}`, { headers })
  sockets.push(socket)
  const heard: Record<string, unknown>[] = []
  socket.on('message', data => { heard.push(JSON.parse(data.toString()) as Record<string, unknown>) })
  await new Promise<void>((resolve, reject) => { socket.once('open', () => resolve()); socket.once('error', reject) })
  const say = (message: object) => socket.send(JSON.stringify(message))
  const next = async (t: string) => {
    await vi.waitFor(() => expect(heard.map(each => each.t)).toContain(t))
    return heard.splice(heard.findIndex(each => each.t === t), 1)[0]!
  }
  return { socket, say, next, heard }
}

const hosted = async (host: string, code?: string) => {
  const storyteller = await open(host, code)
  storyteller.say({ t: 'host', secret: 'secret-one' })
  await storyteller.next('presence')
  return storyteller
}

// fetch refuses to send a path with dots in it, or a length that is not the body's.
const raw = (host: string, address: string, headers: Record<string, string> = {}, method = 'GET') => new Promise<number>((resolve, reject) => {
  const [hostname, port] = host.split(':')
  const request = httpRequest({ hostname, port, path: address, method, headers }, response => {
    response.resume()
    resolve(response.statusCode!)
  })
  request.on('error', reject)
  request.end()
})

const script = JSON.stringify([{ id: '_meta', name: 'Test' }, 'washerwoman'])
const deposit = (get: (address: string, init?: RequestInit) => Promise<Response>, init: RequestInit = {}) =>
  get('/api/scripts', { method: 'POST', body: script, headers: { 'Content-Type': 'application/json' }, ...init })

describe('the exported site', () => {
  it('serves pages without .html, with the headers its rule file names', async () => {
    const { get } = await start()
    const home = await get('/')
    expect(await home.text()).toBe('home')
    expect(home.headers.get('cache-control')).toBe('no-cache')
    expect(home.headers.get('x-content-type-options')).toBe('nosniff')
    expect(home.headers.get('x-frame-options')).toBe('DENY')
    expect(home.headers.get('strict-transport-security')).toContain('max-age=')
    expect(await (await get('/settings')).text()).toBe('settings')
    expect(await (await get('/history')).text()).toBe('history')
    for (const address of ['/assets/art.webp', '/_expo/static/js/entry.js']) {
      expect((await get(address)).headers.get('cache-control'), address).toBe('public, max-age=31536000, immutable')
    }
    expect((await get('/sw.js')).headers.get('content-type')).toBe('text/javascript; charset=utf-8')
  })

  it('rewrites a game\'s address to its template and keeps the query on a redirect', async () => {
    const { get } = await start()
    expect(await (await get('/game/abc')).text()).toBe('board')
    expect(await (await get('/game/abc/history?replay=1')).text()).toBe('replay')
    expect(await (await get('/history/abc')).text()).toBe('one record')
    const moved = await get('/game/abc/?replay=1')
    expect([moved.status, moved.headers.get('location')]).toEqual([301, '/game/abc?replay=1'])
    const slash = await get('/settings/?x=1')
    expect([slash.status, slash.headers.get('location')]).toEqual([307, '/settings?x=1'])
  })

  it('answers anything else with the not-found page, its rule files and its own disk included', async () => {
    const { get, host } = await start()
    const missing = await get('/nothing')
    expect([missing.status, await missing.text()]).toEqual([404, 'not found'])
    for (const address of ['/_headers', '/_redirects', '/%E0%A4%A']) expect((await get(address)).status, address).toBe(404)
    for (const address of ['/../secret.txt', '/%2e%2e%2fsecret.txt', '//evil.example/']) expect(await raw(host, address), address).toBe(404)
  })

  it('never has a missing file remembered as missing', async () => {
    const { get } = await start()
    const gone = await get('/_expo/static/js/old.js')
    expect([gone.status, gone.headers.get('cache-control')]).toEqual([404, 'no-cache'])
  })

  it('answers a repeat with 304 and HEAD with no body', async () => {
    const { get } = await start()
    const tag = (await get('/settings')).headers.get('etag')!
    expect((await get('/settings', { headers: { 'If-None-Match': tag } })).status).toBe(304)
    const head = await get('/settings', { method: 'HEAD' })
    expect([head.status, head.headers.get('content-length'), await head.text()]).toEqual([200, '8', ''])
    expect((await get('/settings', { method: 'POST' })).status).toBe(405)
  })
})

describe('short script links', () => {
  it('keeps a script across a restart until its key deletes it', async () => {
    const data = path.join(folder, 'kept')
    const first = await start({ data })
    const made = await deposit(first.get)
    expect(made.status).toBe(201)
    const { code, key } = await made.json() as { code: string; key: string }
    await first.site.close()
    running.splice(running.indexOf(first.site), 1)

    const { get } = await start({ data })
    const found = await get(`/api/scripts/${code}`)
    expect([found.status, found.headers.get('cache-control'), await found.text()]).toEqual([200, 'no-store', script])
    expect((await get(`/api/scripts/${code}`, { method: 'HEAD' })).status).toBe(204)
    expect((await get(`/api/scripts/${code}`, { method: 'DELETE', headers: { Authorization: 'Bearer wrong' } })).status).toBe(403)
    expect((await get(`/api/scripts/${code}`, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } })).status).toBe(204)
    expect((await get(`/api/scripts/${code}`)).status).toBe(404)
  })

  it('turns away another site, a body without a length or too long, and an address that asks too often', async () => {
    const { get, host } = await start({ perMinute: { deposits: 3 } })
    expect((await get('/api/health')).status).toBe(200)
    expect((await get('/api/scripts')).status).toBe(405)
    expect((await deposit(get, { headers: { Origin: 'https://example.com' } })).status).toBe(403)
    expect(await raw(host, '/api/scripts', { 'Transfer-Encoding': 'chunked' }, 'POST')).toBe(411)
    expect(await raw(host, '/api/scripts', { 'Content-Length': '999999999' }, 'POST')).toBe(413)
    expect((await deposit(get)).status).toBe(201)
    expect((await deposit(get)).status).toBe(429)
  })

  it('counts callers by the proxy\'s last word only when told there is a proxy', async () => {
    const from = (address: string) => ({ headers: { 'X-Forwarded-For': address } })
    const proxied = await start({ trustProxy: true, perMinute: { deposits: 1 } })
    expect((await deposit(proxied.get, from('1.1.1.1'))).status).toBe(201)
    expect((await deposit(proxied.get, from('9.9.9.9, 1.1.1.1'))).status).toBe(429)
    expect((await deposit(proxied.get, from('2.2.2.2'))).status).toBe(201)
    const direct = await start({ perMinute: { deposits: 1 } })
    expect((await deposit(direct.get, from('1.1.1.1'))).status).toBe(201)
    expect((await deposit(direct.get, from('2.2.2.2'))).status).toBe(429)
  })

  it('counts an IPv6 caller by its /64 and a mapped IPv4 one as IPv4', () => {
    expect(networkOf('2001:db8:1:2:aaaa::1')).toBe(networkOf('2001:0db8:0001:0002::ffff'))
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0::/64')
    expect(networkOf('::1')).toBe('0:0:0:0::/64')
    expect(networkOf('::ffff:10.0.0.1')).toBe('10.0.0.1')
    expect(networkOf('10.0.0.1')).toBe('10.0.0.1')
  })

  it('weighs less once a script is gone, so a full shelf can take scripts again', async () => {
    let clock = Date.now()
    const { site } = await start({ now: () => clock })
    const art = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(400_000, 7)]).toString('base64')}`
    expect((await site.shelf.deposit(JSON.stringify([{ id: '_meta', name: 'Heavy', logo: art }]))).status).toBe(201)
    const full = site.shelf.weight()
    expect(full).toBeLessThan(libraryLimits.weight)
    clock += 91 * 24 * 60 * 60 * 1000
    expect(await site.shelf.purge()).toBe(1)
    expect(site.shelf.weight()).toBeLessThan(full - 300_000)
  })
})

describe('the Android app', () => {
  const site = 'botcgrim.cyclingbyte.de'
  // As the app asks the site: its own origin, the site's host.
  const ask = (host: string, method: string, headers: Record<string, string> = {}, body?: string) =>
    new Promise<{ status: number; headers: Record<string, unknown> }>((resolve, reject) => {
      const [hostname, port] = host.split(':')
      const request = httpRequest({ hostname, port, path: '/api/scripts', method, headers: { Host: site, Origin: 'https://localhost', ...headers } }, response => {
        response.resume()
        resolve({ status: response.statusCode!, headers: response.headers })
      })
      request.on('error', reject)
      request.end(body)
    })

  it('is told it may ask, and can read every answer, a refusal too', async () => {
    const { host } = await start({ perMinute: { deposits: 1 } })
    const before = await ask(host, 'OPTIONS', { 'Access-Control-Request-Method': 'DELETE' })
    expect(before.status).toBe(204)
    expect(before.headers['access-control-allow-origin']).toBe('https://localhost')
    expect(before.headers['access-control-allow-methods']).toContain('DELETE')
    expect(before.headers['access-control-allow-headers']).toContain('Authorization')
    for (const status of [201, 429]) {
      const answered = await ask(host, 'POST', { 'Content-Length': String(script.length) }, script)
      expect([answered.status, answered.headers['access-control-allow-origin'], answered.headers.vary]).toEqual([status, 'https://localhost', 'Origin'])
    }
  })

  it('gets no such word for another site', async () => {
    const { host } = await start()
    const refused = await ask(host, 'OPTIONS', { Origin: 'https://example.com' })
    expect([refused.status, refused.headers['access-control-allow-origin']]).toEqual([403, undefined])
  })

  it('may open the site\'s links once its certificate is named', async () => {
    const without = await start()
    expect((await without.get('/.well-known/assetlinks.json')).status).toBe(404)
    const fingerprint = Array<string>(32).fill('AB').join(':')
    const { get } = await start({ appCertificates: [fingerprint] })
    const found = await get('/.well-known/assetlinks.json')
    expect([found.status, found.headers.get('content-type')]).toEqual([200, 'application/json'])
    expect(await found.json()).toEqual([{ relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: 'de.cyclingbyte.botcgrim', sha256_cert_fingerprints: [fingerprint] } }])
  })
})

describe('the shared town\'s sockets', () => {
  it('give one seat to one of two screens that claim it at once', async () => {
    const { host } = await start()
    await hosted(host)
    const screens = await Promise.all([open(host), open(host)])
    for (const screen of screens) screen.say({ t: 'watch' })
    for (const screen of screens) await screen.next('held')
    screens.forEach((screen, i) => screen.say({ t: 'claim', seat: 's1', key: `key-${i}` }))
    await vi.waitFor(() => expect(screens.flatMap(screen => screen.heard.map(each => each.t)).filter(t => t === 'seat' || t === 'taken').sort()).toEqual(['seat', 'taken']))
  })

  it('keep a town\'s secret and claims across a restart', async () => {
    const data = path.join(folder, 'town-kept')
    const first = await start({ data })
    await hosted(first.host)
    const player = await open(first.host)
    player.say({ t: 'watch' })
    player.say({ t: 'claim', seat: 's1', key: 'mine' })
    await player.next('seat')
    const gone = new Promise<number>(resolve => player.socket.once('close', resolve))
    await first.site.close()
    running.splice(running.indexOf(first.site), 1)
    expect(await gone).toBe(1001)

    const { host } = await start({ data })
    const intruder = await open(host)
    intruder.say({ t: 'host', secret: 'another' })
    await intruder.next('refused')
    const again = await open(host)
    again.say({ t: 'watch' })
    expect((await again.next('held')).seats).toEqual(['s1'])
  })

  it('forget a town nobody pushes to', async () => {
    let clock = Date.now()
    const { site, host } = await start({ now: () => clock })
    const storyteller = await hosted(host)
    const screen = await open(host)
    screen.say({ t: 'watch' })
    await screen.next('held')
    storyteller.socket.close()
    // The sweep is asked again until the server has heard the Storyteller's device leave.
    await vi.waitFor(() => {
      clock += idleLifetime + 1
      site.towns.sweep()
      expect(screen.heard.map(each => each.t)).toContain('closed')
    })
    const late = await open(host)
    late.say({ t: 'watch' })
    await late.next('unknown')
  })

  it('survive a frame that is too big, a town that is full and a binary frame', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { host, get } = await start({ caps: { townBytes: 200 } })
    const big = await open(host)
    const closed = new Promise<number>(resolve => big.socket.once('close', resolve))
    big.socket.send('x'.repeat(townLimits.message * 3 + 1))
    expect(await closed).toBe(1009)
    const storyteller = await hosted(host)
    storyteller.socket.send(Buffer.from('binary'))
    storyteller.say({ t: 'town', view: { text: 'x'.repeat(500) } })
    await vi.waitFor(() => expect(error).toHaveBeenCalledWith('town:', 'A town is full'))
    const back = await hosted(host)
    back.say({ t: 'town', view: { n: 1 } })
    const screen = await open(host)
    screen.say({ t: 'watch' })
    expect((await screen.next('town')).view).toEqual({ n: 1 })
    expect((await get('/api/health')).status).toBe(200)
    error.mockRestore()
  })

  it('hold the cap on towns against sockets opened before any was one', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { host } = await start({ caps: { towns: 1 } })
    const early = [await open(host, 'ABCDEF'), await open(host, 'GHJKMN')]
    for (const socket of early) socket.say({ t: 'host', secret: 'secret-one' })
    await vi.waitFor(() => expect(early.map(socket => socket.socket.readyState).sort()).toEqual([WebSocket.OPEN, WebSocket.CLOSED]))
    error.mockRestore()
  })

  it('let one address open only so many towns an hour', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { host } = await start({ caps: { newTownsPerHour: 1 } })
    await hosted(host, 'ABCDEF')
    const second = await open(host, 'GHJKMN')
    const closed = new Promise<number>(resolve => second.socket.once('close', resolve))
    second.say({ t: 'host', secret: 'secret-one' })
    expect(await closed).toBe(1013)
    error.mockRestore()
  })

  it('keep nothing of what arrives after a town is stopped', async () => {
    const { host } = await start()
    const storyteller = await hosted(host)
    storyteller.say({ t: 'close' })
    storyteller.say({ t: 'script', script: 'late' })
    await new Promise<void>(resolve => storyteller.socket.once('close', () => resolve()))
    const screen = await open(host)
    screen.say({ t: 'watch' })
    await screen.next('unknown')
  })

  it('end screens that stop reading once too much waits for them', async () => {
    const { host, get } = await start({ caps: { backlog: 1_000_000 } })
    const storyteller = await hosted(host)
    const stalled = await open(host)
    stalled.say({ t: 'watch' })
    await stalled.next('held')
    stalled.socket.pause()
    const closed = new Promise<void>(resolve => stalled.socket.once('close', () => resolve()))
    for (let i = 0; i < 6; i++) storyteller.say({ t: 'town', view: { i, text: 'x'.repeat(3_000_000) } })
    await vi.waitFor(async () => {
      stalled.socket.resume()
      await closed
    }, { timeout: 4000 })
    expect((await get('/api/health')).status).toBe(200)
  })

  it('end a screen that never says who it is', async () => {
    const { host } = await start({ pingEvery: 30 })
    const quiet = await open(host)
    await new Promise<void>(resolve => quiet.socket.once('close', () => resolve()))
  })

  it('turn away another site and more sockets or towns than the server keeps, before the upgrade', async () => {
    const { host, get } = await start({ caps: { towns: 1, socketsPerAddress: 2 } })
    expect((await get('/api/town/ABCDEF')).status).toBe(426)
    await expect(open(host, 'ABCDEF', { Origin: 'https://example.com' })).rejects.toThrow('403')
    await hosted(host)
    await expect(open(host, 'GHJKMN')).rejects.toThrow('503')
    await open(host)
    await expect(open(host)).rejects.toThrow('503')
  })
})
