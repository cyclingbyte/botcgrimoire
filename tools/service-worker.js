const CACHE_PREFIX = 'botc-grimoire-'
const CACHE = `${CACHE_PREFIX}__VERSION__`
const ASSET_CACHE = CACHE_PREFIX + 'assets'
const PRECACHE = /* __PRECACHE__ */ []
const PRECACHE_URLS = new Set(PRECACHE.map((entry) => entry[0]))

// A navigation cannot use a response that carries redirect history.
const navigable = (response) => response.redirected ? new Response(response.body, {
  status: response.status, statusText: response.statusText, headers: response.headers,
}) : response

const hashOf = async (bytes) => {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return btoa(String.fromCharCode(...digest))
}

const matchesHash = async (response, hash) => {
  if (!response?.ok || response.status === 206) return false
  return await hashOf(await response.arrayBuffer()) === hash
}

// Reads a response once, checks its SHA-256 and returns a fresh non-redirected Response backed
// by the verified bytes so Cache.put writes directly without teeing the network stream.
const verified = async (response, hash) => {
  if (!response?.ok || response.status === 206) return undefined
  const bytes = await response.arrayBuffer()
  if (await hashOf(bytes) !== hash) return undefined
  return new Response(bytes, {
    status: response.status, statusText: response.statusText, headers: response.headers,
  })
}

// Code, fonts and art carry a content hash in their file name, so they share one immutable
// cache across releases and reuse the browser's HTTP cache on first install. Pages and other
// stable URLs live in the versioned shell cache and always validate against the host.
const hashedName = (url) => url.startsWith('/assets/') || url.startsWith('/_expo/static/')

const download = async (url, hash) => {
  if (hashedName(url)) {
    const cached = await verified(await fetch(new Request(url)), hash)
    if (cached) return cached
  }
  const response = await verified(await fetch(new Request(url, { cache: 'reload' })), hash)
  if (!response) throw new Error(`Incomplete build: ${url}`)
  return response
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shellCache = await caches.open(CACHE)
    const assetCache = await caches.open(ASSET_CACHE)
    // Index existing hashed assets once so fresh installs skip hundreds of empty cache lookups.
    const existingAssets = new Set((await assetCache.keys()).map((request) => new URL(request.url).pathname))
    const previous = await Promise.all((await caches.keys())
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE && name !== ASSET_CACHE)
      .reverse().map((name) => caches.open(name)))
    const addedAssets = []
    let next = 0
    let aborted = false
    const copy = async () => {
      let writeError
      let writing = Promise.resolve()
      const flushWrite = async () => {
        await writing
        if (writeError) throw writeError
      }
      const startWrite = (promise) => {
        writing = promise.catch((error) => { writeError ??= error })
      }
      try {
        while (!aborted && next < PRECACHE.length) {
          const [url, hash] = PRECACHE[next++]
          if (hashedName(url)) {
            // Verify in place so updates never duplicate unchanged art, fonts or chunks.
            if (existingAssets.has(url) && await matchesHash(await assetCache.match(url), hash)) continue
            let response
            for (const old of previous) {
              const candidate = await verified(await old.match(url), hash)
              if (candidate) { response = candidate; break }
            }
            if (!response) response = await download(url, hash)
            await flushWrite()
            if (aborted) break
            if (!existingAssets.has(url)) addedAssets.push(url)
            startWrite(assetCache.put(url, response))
            continue
          }
          let response
          // Verify bytes, even for stable URLs and builds made before hashes were recorded.
          for (const old of previous) {
            const candidate = await verified(await old.match(url), hash)
            if (candidate) { response = candidate; break }
          }
          if (!response) response = await download(url, hash)
          await flushWrite()
          if (aborted) break
          startWrite(shellCache.put(url, response))
        }
        await flushWrite()
      } catch (error) {
        aborted = true
        await writing
        throw error
      }
    }
    // Bound downloads so installation leaves room for the screen the user is opening.
    const results = await Promise.allSettled(Array.from({ length: 4 }, copy))
    const failed = results.find((result) => result.status === 'rejected')
    if (failed) {
      // Wait for every writer before removing a partial build. The active build stays intact.
      await caches.delete(CACHE)
      await Promise.all(addedAssets.map((url) => assetCache.delete(url)))
      if ((await assetCache.keys()).length === 0) await caches.delete(ASSET_CACHE)
      throw failed.reason
    }
    // The build waits for a page to ask for it, so a game in view is never reloaded.
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(CACHE_PREFIX) && name !== CACHE && name !== ASSET_CACHE) await caches.delete(name)
    }
    const assetCache = await caches.open(ASSET_CACHE)
    for (const request of await assetCache.keys()) {
      if (!PRECACHE_URLS.has(new URL(request.url).pathname)) await assetCache.delete(request)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('message', (event) => {
  if (event.data === 'GET_UPDATE_VERSION') {
    event.source?.postMessage({ type: 'UPDATE_VERSION', version: CACHE })
    return
  }
  if (event.data !== 'APPLY_UPDATE') return
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  // The Worker or the host answers these, never the app: a cached shell or the offline not-found
  // page must never stand in for the site's API.
  if (/^\/(api|cdn-cgi)(\/|$)/.test(url.pathname)) return
  event.respondWith((async () => {
    // Storage can be evicted or unavailable. That must not break an online launch.
    const cached = async (cacheName, key) => {
      const cache = await caches.open(cacheName).catch(() => undefined)
      return cache?.match(key).catch(() => undefined)
    }
    if (event.request.mode === 'navigate') {
      const pathname = url.pathname.replace(/\/$/, '').replace(/\.html$/, '')
      // Game IDs exist only on this device, so their HTML is the exported route template,
      // named `_` by tools/build-pwa.mjs.
      const route = /^\/game\/[^/]+\/history$/.test(pathname) ? '/game/_/history.html'
        : /^\/game\/[^/]+$/.test(pathname) ? '/game/_.html'
        : /^\/history\/[^/]+$/.test(pathname) ? '/history/_.html'
        : `${pathname || '/index'}.html`
      const response = await cached(CACHE, route)
      if (response?.ok) return navigable(response)
      if (!PRECACHE_URLS.has(route)) {
        const missing = await cached(CACHE, '/404.html')
        if (missing) return new Response(missing.body, { status: 404, headers: missing.headers })
      }
      // A missing route must reach the host, not silently become the cached homepage.
      // Do not cache fresh HTML beside code from an older build.
      return fetch(event.request)
    }
    // Gate subresource reads by this build's precache list so a waiting build never leaks assets.
    if (PRECACHE_URLS.has(url.pathname)) {
      const hit = await cached(hashedName(url.pathname) ? ASSET_CACHE : CACHE, url.pathname)
      if (hit) return hit
    }
    return fetch(event.request)
  })())
})
