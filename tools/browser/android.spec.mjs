import { expect, test } from '@playwright/test'

import { open } from './app.mjs'

// The export as the Android app runs it: the same files, with the native side stood in for. The
// app asks the named site for everything it cannot do itself, so those requests are handed on to
// the test server, and a link is delivered the way Android delivers one.
const site = 'https://botcgrim.cyclingbyte.de'

// What Android's bridge gives the page: enough for the App plugin to be listened to and told.
const native = () => {
  const listeners = {}
  window.left = 0
  window.androidBridge = { postMessage: () => {} }
  window.Capacitor = {
    PluginHeaders: [{ name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'promise' },
      { name: 'minimizeApp', rtype: 'promise' }] }],
    nativeCallback: (plugin, method, options, callback) => {
      if (plugin === 'App' && method === 'addListener') listeners[options.eventName] = callback
      return options.eventName ?? ''
    },
    nativePromise: (plugin, method) => {
      if (method === 'minimizeApp') window.left++
      return Promise.resolve()
    },
  }
  window.listening = () => !!listeners.appUrlOpen && !!listeners.backButton
  window.openLink = (url) => listeners.appUrlOpen({ url })
  window.back = (canGoBack) => listeners.backButton({ canGoBack })
}

const app = async (browser, baseURL) => {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
  await context.addInitScript(native)
  const asked = []
  await context.route(`${site}/**`, async (route) => {
    const request = route.request()
    asked.push(`${request.method()} ${new URL(request.url()).pathname}`)
    const answer = await route.fetch({ url: request.url().replace(site, baseURL), headers: { ...request.headers(), origin: baseURL } })
    await route.fulfill({ response: answer, headers: { ...answer.headers(), 'access-control-allow-origin': '*' } })
  })
  await context.routeWebSocket(`${site.replace('https', 'wss')}/**`, (socket) => {
    asked.push(`WS ${new URL(socket.url()).pathname}`)
  })
  const page = await context.newPage()
  return { context, page, asked }
}

const file = (name) => [{ id: '_meta', name }, 'washerwoman', 'chef', 'poisoner', 'imp']
const deliver = async (page, url) => {
  await page.waitForFunction(() => window.listening?.())
  await page.evaluate((link) => window.openLink(link), url)
}

test('a link handed to the app opens its script, from Home and again with Scripts on show', async ({ browser, baseURL, request }) => {
  const codes = []
  for (const name of ['First Link', 'Second Link']) {
    codes.push((await (await request.post('/api/scripts', { data: file(name), headers: { 'Content-Type': 'application/json' } })).json()).code)
  }
  const { context, page, asked } = await app(browser, baseURL)
  try {
    await open(page, '/')
    await deliver(page, `${site}/scripts#s=${codes[0]}`)
    await expect(page.getByRole('heading', { name: 'First Link', exact: true })).toBeVisible()
    await deliver(page, `${site}/scripts#s=${codes[1]}`)
    await expect(page.getByRole('heading', { name: 'Second Link', exact: true })).toBeVisible()
    expect(asked).toEqual([`GET /api/scripts/${codes[0]}`, `GET /api/scripts/${codes[1]}`])

    // A link the app shares names the site, not the address its own page has.
    await page.getByRole('button', { name: 'Save to your scripts', exact: true }).click()
    await page.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(page.getByText(new RegExp(`^${site}/scripts#s=[A-Z0-9]{8}$`))).toBeVisible()
  } finally {
    await context.close()
  }
})

test('a town link handed to the app follows that town, and the next one takes its place', async ({ browser, baseURL }) => {
  const { context, page, asked } = await app(browser, baseURL)
  try {
    await open(page, '/')
    await deliver(page, `${site}/town?code=ABCDEF`)
    await expect(page).toHaveURL(/\/town\?code=ABCDEF$/)
    await expect.poll(() => asked).toContain('WS /api/town/ABCDEF')
    await deliver(page, `${site}/town?code=GHJKMN`)
    await expect(page).toHaveURL(/\/town\?code=GHJKMN$/)
    await expect.poll(() => asked).toContain('WS /api/town/GHJKMN')
  } finally {
    await context.close()
  }
})

test('Android\'s Back closes a window, then goes back a page, then leaves the app', async ({ browser, baseURL }) => {
  const { context, page } = await app(browser, baseURL)
  const back = () => page.evaluate(() => window.back(history.length > 1 && location.pathname !== '/'))
  try {
    await open(page, '/')
    await page.waitForFunction(() => window.listening?.())
    await page.getByRole('button', { name: 'Scripts', exact: true }).click()
    await page.getByRole('button', { name: 'Import a script', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await back()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/\/scripts$/)
    await back()
    await expect(page.getByRole('button', { name: 'New game', exact: true })).toBeVisible()
    await back()
    await expect.poll(() => page.evaluate(() => window.left)).toBe(1)
  } finally {
    await context.close()
  }
})

test('a link closes the window that was open over the page', async ({ browser, baseURL, request }) => {
  const made = await request.post('/api/scripts', { data: file('Behind A Window'), headers: { 'Content-Type': 'application/json' } })
  const { code } = await made.json()
  const { context, page } = await app(browser, baseURL)
  try {
    await open(page, '/scripts')
    await page.getByRole('button', { name: 'Import a script', exact: true }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await deliver(page, `${site}/scripts#s=${code}`)
    await expect(page.getByRole('heading', { name: 'Behind A Window', exact: true })).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  } finally {
    await context.close()
  }
})
