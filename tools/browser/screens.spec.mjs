import { expect, test } from '@playwright/test'

import { open, storedSettings } from './app.mjs'

test.use({ serviceWorkers: 'block' })

// A hover can still brighten a preview when the scenery is stopped.
const movingScenes = page => page.locator('[data-scenery]').evaluateAll(scenes => scenes.filter(scene =>
  scene.getAnimations({ subtree: true }).some(run => run.playState === 'running' && run.effect.getTiming().iterations === Infinity)
).map(scene => scene.className))

test('one illustrated choice changes the whole grimoire and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, '/settings')
  const group = page.getByRole('radiogroup', { name: 'Grimoire theme' })
  const motion = page.getByRole('switch', { name: 'Animate the background' })
  const village = group.getByRole('radio', { name: 'The village' })
  const woodland = group.getByRole('radio', { name: 'The woodland' })
  await expect(group.getByRole('radio')).toHaveCount(3)
  await expect(village).toBeChecked()
  await expect.poll(() => movingScenes(page)).toEqual(['frieze full', 'theme-art', 'theme-art', 'theme-art'])
  await village.press('ArrowDown')
  await expect(group.getByRole('radio', { name: 'The bell tower' })).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'belfry')
  await woodland.check()
  await expect(group.getByRole('radio', { checked: true })).toHaveCount(1)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'woodland')
  await motion.uncheck()
  await expect.poll(() => movingScenes(page)).toEqual([])
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  const lamps = page.locator('.home-cover .lamp')
  await expect(lamps).toHaveCount(2)
  await expect(lamps.first()).toHaveCSS('animation-play-state', 'paused')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(woodland).toBeChecked()
  await motion.check()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(motion).toBeDisabled()
  await expect.poll(() => movingScenes(page)).toEqual([])
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(lamps.first()).toHaveCSS('animation-name', 'none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(lamps.first()).toHaveCSS('animation-play-state', 'running')
})

test('a narrow phone fits a long Settings title and keeps Language in reach down the page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 590 })
  await open(page, '/nb-no')
  // A second page load can interrupt the first visit's language save.
  await page.getByRole('button', { name: 'Innstillinger', exact: true }).click()
  const title = page.getByRole('heading', { name: 'Innstillinger', exact: true })
  await expect(title).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  expect(await title.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.getByRole('heading', { name: 'Om', exact: true }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('button', { name: 'Språk, Norsk bokmål', exact: true })).toBeInViewport()
})

test('About keeps the shop with source and credits in reach on a narrow phone, and asks for no tip', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 590 })
  await open(page, '/settings')
  const shop = page.getByRole('link', { name: 'Buy the physical Grimoire', exact: true })
  const source = page.getByRole('link', { name: 'Source code on GitHub', exact: true })
  await expect(shop).toHaveAttribute('href', 'https://bloodontheclocktower.com/pages/buy')
  await expect(page.locator('a[href*="ko-fi"]')).toHaveCount(0)
  await expect(source).toHaveAttribute('href', 'https://github.com/cyclingbyte/botcgrimoire')
  await expect(source).toHaveAttribute('target', '_blank')
  await shop.scrollIntoViewIfNeeded()
  await expect(shop).toBeInViewport()
  await expect(source).toBeInViewport()

  await page.getByRole('button', { name: 'Credits', exact: true }).click()
  const credits = page.getByRole('dialog', { name: 'Game credits' })
  await expect(credits).toContainText('Steven Medway and The Pandemonium Institute')
  await expect(credits).toContainText('MIT license')
  await page.keyboard.press('Escape')
  await expect(credits).toBeHidden()
  await expect(shop).toBeInViewport()
})

for (const [theme, detail] of [
  ['The village', '.village-light'],
  ['The bell tower', '.bell-flight'],
  ['The woodland', '.flame'],
]) {
  test(`${theme} moves only in the foreground, from Home to the board`, async ({ page }) => {
    const press = name => page.getByRole('button', { name, exact: true }).click()
    const moving = () => movingScenes(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await open(page, '/settings')
    await page.getByRole('radio', { name: theme, exact: true }).check()
    await press('Back')
    await expect.poll(moving).toEqual(['landscape'])
    await expect(page.locator('.landscape ' + detail).first()).toBeVisible()
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(moving).toEqual([])

    // On a short phone the clock or second lantern fits between the tokens and the menu.
    await page.setViewportSize({ width: 568, height: 320 })
    const home = page.locator('.home-cover.side')
    await expect(home.locator('.fan')).toBeVisible()
    const fan = await home.locator('.fan').boundingBox()
    const menu = await home.locator('.controls').boundingBox()
    const light = await home.locator('.clock-hand, .lamp.far .lantern').boundingBox()
    expect(light.x + light.width / 2).toBeGreaterThan(fan.x + fan.width)
    expect(light.x + light.width / 2).toBeLessThan(menu.x)
    await page.setViewportSize({ width: 390, height: 844 })

    await press('New game')
    await expect(page.getByRole('button', { name: 'Trouble Brewing', exact: true })).toBeVisible()
    await expect.poll(moving).toEqual([])
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect.poll(moving).toEqual(['frieze full'])
    await press('Trouble Brewing')
    await expect.poll(moving).toEqual(['frieze'])
    await press('Shuffle characters')
    await press('Open grimoire')
    await expect(page.getByRole('button', { name: 'Deal at random' })).toBeVisible()
    await expect.poll(moving).toEqual(['frieze'])
    await press('Deal at random')
    await expect.poll(moving).toEqual(['board-scene'])
    await expect(page.locator('.board-scene ' + detail).first()).toBeVisible()
    await press('More')
    await press('Arrange the seats')
    await expect.poll(moving).toEqual([])
  })
}

test('every theme centres the game actions above three evenly spaced shortcuts on a wide Home', async ({ page }) => {
  const button = name => page.getByRole('button', { name, exact: true })
  const centre = box => box.x + box.width / 2
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, '/settings')
  for (const theme of ['The village', 'The bell tower', 'The woodland']) {
    await page.getByRole('radio', { name: theme, exact: true }).check()
    await button('Back').click()
    await expect(button('New game')).toBeInViewport()
    const [play, join, scripts, history, settings] = await Promise.all(
      ['New game', 'Join a town', 'Scripts', 'History', 'Settings'].map(name => button(name).boundingBox()),
    )
    for (const box of [play, join, history]) expect(centre(box)).toBeCloseTo(640, 1)
    expect(join.y).toBeGreaterThanOrEqual(play.y + play.height)
    expect(history.y).toBeGreaterThanOrEqual(join.y + join.height)
    expect(scripts.y).toBeCloseTo(history.y)
    expect(settings.y).toBeCloseTo(history.y)
    expect(centre(history) - centre(scripts)).toBeCloseTo(centre(settings) - centre(history), 1)
    await button('Settings').click()
  }
})

test('a direct load on a wide window draws the wide layout', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, '/scripts')
  const logo = page.getByRole('button', { name: 'Open Trouble Brewing', exact: true }).locator('img')
  await expect.poll(async () => (await logo.boundingBox())?.width).toBe(112)
})

test('the deal keeps the paper edges at the sides of a wide window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, '/new?script=tb')
  const band = page.locator('#script-sheet-band-townsfolk')
  await expect(band).toBeInViewport()
  expect((await band.boundingBox()).width).toBeLessThan(1280)
  // The text column is narrow, but even its sticky headings use the full page gradient.
  const continuous = await page.locator('.paper-texture:visible').evaluateAll(layers => layers.every(layer =>
    layer.clientWidth === innerWidth || getComputedStyle(layer).backgroundSize.endsWith(`${innerWidth}px 100%`)))
  expect(continuous).toBe(true)
})

test('on a phone the script fills the width and the deal controls stay clear of the list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/new')
  await page.getByRole('button', { name: 'Trouble Brewing', exact: true }).click()
  const list = page.locator('#script-sheet-scroll')
  const start = page.getByRole('button', { name: 'Open grimoire', exact: true })
  await expect(start).toBeInViewport()
  await expect.poll(async () => {
    const rows = await list.boundingBox()
    const action = await start.boundingBox()
    return rows?.x === 0 && rows.width === 390 && action && rows.y + rows.height <= action.y
  }).toBe(true)
})

test('the export holds its controls but not its text until React has hydrated it', async ({ browser, baseURL, page }) => {
  // Without JavaScript the page stays as exported, as every page is until React hydrates it.
  const exported = await browser.newContext({ baseURL, javaScriptEnabled: false })
  try {
    const before = await exported.newPage()
    await before.goto('/settings')
    const held = before.getByRole('button', { name: 'Language, English', exact: true })
    await expect(held).toHaveCSS('pointer-events', 'none')
    await expect(held).toHaveCSS('opacity', '0.4')
    await expect(before.getByRole('heading', { name: 'Settings', exact: true })).toHaveCSS('opacity', '1')
  } finally { await exported.close() }
  await open(page, '/settings')
  const live = page.getByRole('button', { name: 'Language, English', exact: true })
  await expect(live).toHaveCSS('pointer-events', 'auto')
  await expect(live).toHaveCSS('opacity', '1')
})

test('a language\'s Home opens in its language and keeps it until another is chosen', async ({ page, request }) => {
  const errors = []
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  // React 19 reports a hydration mismatch as an uncaught error, not on the console.
  page.on('pageerror', (error) => errors.push(error.message))
  // The browser asks for English; a first visit to the French Home stays French.
  await open(page, '/fr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByRole('heading', { name: 'BotC Grimoire', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Nouvelle partie', exact: true })).toBeVisible()
  // A first visit is offered what the app is; the card's text stays out of sight until asked for,
  // and once the prompt is followed, the button beside the badge still opens it.
  const reading = page.getByRole('heading', { level: 2, name: 'Un grimoire numérique pour Blood on the Clocktower', exact: true })
  await expect(reading).toBeHidden()
  const prompt = page.getByRole('button', { name: /^Première visite.+Découvrez l'app$/ })
  await prompt.click()
  await expect(reading).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(reading).toBeHidden()
  await expect(prompt).toHaveCount(0)
  await page.getByRole('button', { name: "À propos de l'app", exact: true }).click()
  await expect(reading).toBeVisible()
  await page.keyboard.press('Escape')
  // The export and the first render agree: a production build reports a mismatch only by number.
  expect(errors.filter((text) => /hydrat|react\.dev\/errors\/(418|423|425)/i.test(text))).toEqual([])
  // Another screen loaded later keeps it rather than the browser's.
  await open(page, '/settings')
  const french = page.getByRole('button', { name: 'Langue, Français', exact: true })
  await expect(french).toBeVisible()
  // A saved choice wins over every later entry URL.
  await french.click()
  await page.getByRole('button', { name: 'English (en)', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Language, English', exact: true })).toBeVisible()
  await expect.poll(async () => (await storedSettings(page))?.locale).toBe('en')
  await open(page, '/de')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await open(page, '/fr')
  await expect(page).toHaveURL(/\/fr$/)
  await expect(page.getByRole('button', { name: 'New game', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await open(page, '/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  const slash = await request.get('/fr/', { maxRedirects: 0 })
  expect(new URL(slash.headers().location, 'http://127.0.0.1:4173').pathname).toBe('/fr')
  expect((await request.get('/xx')).status()).toBe(404)
})

test('a character created from the phone catalogue joins the draft', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/scripts')
  await page.getByRole('button', { name: 'Compose a script', exact: true }).click()
  await page.getByRole('button', { name: 'Add characters', exact: true }).click()
  await page.getByRole('button', { name: 'Create a character', exact: true }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Lamplighter')
  await page.getByRole('textbox', { name: 'Ability', exact: true }).fill('Each night, learn a number.')
  await page.getByRole('button', { name: 'Save and add to script', exact: true }).click()
  // The catalogue is still open for more additions, with the new character chosen.
  await expect(page.getByRole('checkbox', { name: 'Remove Lamplighter', exact: true })).toBeChecked()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove Lamplighter', exact: true })).toBeVisible()
})

test('an address with no page says so in the chosen language, and leads back to Home', async ({ page }) => {
  await open(page, '/nowhere')
  await expect(page.getByRole('heading', { name: 'Page not found', exact: true })).toBeVisible()
  await open(page, '/settings')
  await page.getByRole('button', { name: 'Language, English', exact: true }).click()
  await page.getByRole('button', { name: 'Français (fr)', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Langue, Français', exact: true })).toBeVisible()
  await expect.poll(async () => (await storedSettings(page))?.locale).toBe('fr')
  for (const address of ['/nowhere', '/fr/nowhere', '/_sitemap']) {
    await open(page, address)
    await expect(page.getByRole('heading', { name: 'Page introuvable', exact: true })).toBeVisible()
    await expect(page.getByText('Unmatched Route')).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Accueil', exact: true }).last().click()
  await expect(page).toHaveURL(/\/fr$/)
})
