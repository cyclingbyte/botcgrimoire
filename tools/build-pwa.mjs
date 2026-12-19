import { createHash } from 'node:crypto'
import { readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
// Hosts and proxies disagree about how `[` and `+` are spelled in an address, so no exported
// file name holds them. A dynamic route's template takes `_` (no game ID is one, see mintGameId), the
// not-found page the name the server serves for a missing route. public/_redirects and the
// service worker below name the same files. For the same reason app.json turns off Expo
// Router's async routes on the web, which would name script chunks after these route files.
for (const [from, to] of [
  ['game/[id]', 'game/_'], ['game/[id].html', 'game/_.html'],
  ['history/[id].html', 'history/_.html'], ['+not-found.html', '404.html'],
]) await rename(path.join(root, from), path.join(root, to))
// Each language's Home is exported under its own name, so its template serves nothing.
await rm(path.join(root, '[lang].html'))
// Neither the not-found page nor the sitemap may be indexed. Both are the app's own page now, which
// already says so; one that still came from Expo would carry no tag of its own.
for (const file of ['404.html', '_sitemap.html']) {
  const location = path.join(root, file)
  const html = await readFile(location, 'utf8')
  if (!/name="robots"/.test(html)) await writeFile(location, html.replace('</head>', '<meta name="robots" content="noindex, follow"/></head>'))
}
// Include exported routes, scripts, fonts and all art, even files never opened online.
// Crawler and build-only files stay out of the offline download.
const excluded = new Set([
  'sw.js', '_headers', '_redirects', 'search.jpg',
  'robots.txt', 'sitemap.xml', '_sitemap.html', 'icons/favicon.png', '_expo/.routes.json',
])
const files = (await readdir(root, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .filter((file) => !excluded.has(file) && !file.endsWith('.map'))
  .sort()
const hash = createHash('sha256')
const template = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
hash.update(template)
const precache = []
for (const file of files) {
  const bytes = await readFile(path.join(root, file))
  hash.update(file)
  hash.update(bytes)
  precache.push([`/${file}`, createHash('sha256').update(bytes).digest('base64')])
}
const version = hash.digest('hex').slice(0, 20)
await writeFile(path.join(root, 'sw.js'), template
  .replace('__VERSION__', version)
  .replace('/* __PRECACHE__ */ []', JSON.stringify(precache)))
console.log(`PWA: ${files.length} files precached, version ${version}`)
