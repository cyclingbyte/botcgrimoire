import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer, request as forward } from 'node:http'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Run the production server, on a port and databases of its own. Only the worker script varies
// between test releases; a proxy is needed because browsers fetch worker updates outside
// Playwright's routing.
const root = fileURLToPath(new URL('../../', import.meta.url))
const data = await mkdtemp(path.join(tmpdir(), 'botc-browser-'))
const site = spawn(process.execPath, [path.join(root, 'build/server.cjs')], {
  stdio: ['ignore', 'pipe', 'inherit'],
  // Every spec calls from this one machine, so the limits per address are set out of their way.
  env: { ...process.env, PORT: '0', HOST: '127.0.0.1', DIST: path.join(root, 'dist'), DATA_DIR: data,
    DEPOSITS_PER_MINUTE: '1000', READS_PER_MINUTE: '10000', NEW_TOWNS_PER_HOUR: '1000' },
})
const port = await new Promise((resolve, reject) => {
  site.once('exit', code => reject(new Error(`The server stopped with ${code}`)))
  site.stdout.on('data', text => {
    const found = /Listening on port (\d+)/.exec(String(text))
    if (found) resolve(Number(found[1]))
  })
})
const original = await readFile(new URL('../../dist/sw.js', import.meta.url), 'utf8')
let release = 'v1'
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1:4173')
    if (url.pathname === '/__test__/ready') { response.end('ready'); return }
    if (url.pathname === '/__test__/release' && request.method === 'POST') {
      const next = url.searchParams.get('version')
      if (!['v1', 'v2', 'broken'].includes(next)) {
        response.writeHead(400); response.end(); return
      }
      release = next
      response.end(release); return
    }
    if (url.pathname === '/sw.js') {
      let script = original.replace(/\$\{CACHE_PREFIX\}[^`]+/, '${CACHE_PREFIX}' + release)
      if (release === 'broken') script = script.replace('const PRECACHE = [',
        'const PRECACHE = [["/__test__/missing.js","' + '0'.repeat(44) + '"],')
      response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' })
      response.end(script); return
    }
    if (url.pathname === '/__test__/missing.js') { response.writeHead(503); response.end(); return }
    // The request goes on as it came, the host it named included.
    const onward = forward({ host: '127.0.0.1', port, method: request.method, path: request.url, headers: request.headers }, answer => {
      response.writeHead(answer.statusCode, answer.headers)
      answer.pipe(response)
    })
    onward.on('error', error => { console.error(error); response.destroy() })
    request.pipe(onward)
  } catch (error) {
    console.error(error)
    response.writeHead(500); response.end(String(error))
  }
})
// The shared town's sockets go straight through to the server.
server.on('upgrade', (request, socket, head) => {
  const upstream = connect(port, '127.0.0.1', () => {
    const lines = [`${request.method} ${request.url} HTTP/1.1`]
    for (let i = 0; i < request.rawHeaders.length; i += 2) lines.push(`${request.rawHeaders[i]}: ${request.rawHeaders[i + 1]}`)
    upstream.write(`${lines.join('\r\n')}\r\n\r\n`)
    if (head.length > 0) upstream.write(head)
    upstream.pipe(socket)
    socket.pipe(upstream)
  })
  const drop = () => { upstream.destroy(); socket.destroy() }
  upstream.on('error', drop)
  socket.on('error', drop)
})
server.listen(4173, '127.0.0.1')
const stop = async () => {
  server.closeAllConnections()
  server.close()
  site.removeAllListeners('exit')
  const gone = new Promise(resolve => site.once('exit', resolve))
  site.kill('SIGTERM')
  await gone
  await rm(data, { recursive: true, force: true })
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
