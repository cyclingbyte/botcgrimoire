// What the device says about itself, reduced: the browser and system by name for a feedback
// email the person reads before sending. Below the features, since Settings reads it.

// First match wins: Edge and every iPhone browser also claim Chrome or Safari, and Android claims
// Linux.
const browsers: readonly (readonly [name: string, pattern: RegExp])[] = [
  ['Edge', /Edg(?:A|iOS)?\/(\d+)/],
  ['Samsung Internet', /SamsungBrowser\/(\d+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /Version\/(\d+).*Safari/],
]
const systems: readonly (readonly [name: string, pattern: RegExp])[] = [
  ['iOS', /iPhone|iPad|iPod/],
  ['Android', /Android/],
  ['ChromeOS', /CrOS/],
  ['macOS', /Mac OS X/],
  ['Windows', /Windows/],
  ['Linux', /Linux/],
]

const browserOf = (agent: string) => {
  for (const [name, pattern] of browsers) {
    const major = pattern.exec(agent)?.[1]
    if (major) return { name, major }
  }
  return undefined
}

// A name, a major version and a system rather than the whole user agent. An agent none of these
// know stays whole, since the person reads it before sending.
export const browserName = (agent: string): string => {
  const browser = browserOf(agent)
  if (!browser) return agent
  const system = systems.find(([, pattern]) => pattern.test(agent))?.[0]
  return [`${browser.name} ${browser.major}`, system].filter(Boolean).join(', ')
}

// The installed app runs standalone; iPhone also flags a page opened from the home screen.
export const isInstalled = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches === true || (navigator as { readonly standalone?: boolean }).standalone === true

// The running build is the one its service worker precached, and the worker names it on request
// (tools/service-worker.js). Its first seven characters tell builds apart, as a short commit
// hash does. A page no worker controls yet, such as the first load or the development server,
// has no version.
const cachePrefix = 'botc-grimoire-'
export const shortVersion = (cache: string): string | undefined =>
  cache.startsWith(cachePrefix) && cache.length > cachePrefix.length ? cache.slice(cachePrefix.length, cachePrefix.length + 7) : undefined

// Hears the build's name from the worker, now and after a new worker takes over the page. Returns
// the way to stop listening.
export const watchBuildVersion = (heard: (version: string | undefined) => void): (() => void) => {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return () => {}
  const workers = navigator.serviceWorker
  const message = (event: MessageEvent) => {
    const data: unknown = event.data
    if (typeof data !== 'object' || data === null) return
    const { type, version } = data as { readonly type?: unknown; readonly version?: unknown }
    if (type === 'UPDATE_VERSION' && typeof version === 'string') heard(shortVersion(version))
  }
  // The first visit's worker takes over the page once it has downloaded everything.
  const ask = () => workers.controller?.postMessage('GET_UPDATE_VERSION')
  workers.addEventListener('message', message)
  workers.addEventListener('controllerchange', ask)
  workers.startMessages()
  ask()
  return () => {
    workers.removeEventListener('message', message)
    workers.removeEventListener('controllerchange', ask)
  }
}
