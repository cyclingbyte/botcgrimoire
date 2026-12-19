// The navigator, inside the providers so it can read the palette and the translator: no header,
// since each screen draws its own title on the felt, and the felt behind every transition so a
// route change never flashes white. Head keeps the page's metadata and the document language in
// sync with the chosen language and the board's phase once the app runs; the document writes
// them into the static export.
import { Stack, usePathname } from 'expo-router'
import Head from 'expo-router/head'
import { useEffect, useLayoutEffect, useMemo } from 'react'

import { scriptName, themes } from '../../content'
import { tokenArt } from '../../content/generated/art'
import { useStore } from '../../store'
import { phaseLabel } from '../../store/gameSummary'
import { artIds } from '../../store/scriptSheet'
import { preloadArt, preloadImage } from '../../ui/preloadArt'
import { palette } from '../../ui/theme'
import '../../ui/themes.css'
import { useAppLinks } from './appLinks'
import { followShades, keepsOneBar, phoneBar } from './barColour'
import { followPwaRoute, registerPwa } from './pwa'
import { VelvetColourContext } from '../../ui/Velvet'
import { pageTags } from './pageTags'

export const Navigator = () => {
  useEffect(registerPwa, [])
  useAppLinks()
  const store = useStore()
  const p = palette
  const pathname = usePathname()
  useEffect(() => followPwaRoute(pathname), [pathname])
  const script = pathname.startsWith('/game/') ? store.session?.game.script : undefined
  useEffect(() => {
    // Token discs and the neutral back are needed as soon as the board or discovery opens.
    if (!script) return
    for (const art of [tokenArt.character_back, tokenArt.character_bg, tokenArt.reminder_bg]) {
      if (art) void preloadImage(art.uri)
    }
  }, [script])
  const { locale, boardColour, boardMotion } = store.settings
  // The dialog layer sits outside the stack, so the document owns the theme.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = themes[boardColour]
    root.dataset.animate = String(boardMotion !== false)
    // Where the phone keeps one bar colour under the page, every theme's foot sinks into it.
    if (keepsOneBar(navigator.userAgent, !window.matchMedia('(display-mode: browser)').matches)) root.style.setProperty('--ground', phoneBar)
    // The phone's bars take the cloth, dimmed under any open shade.
    return followShades(getComputedStyle(root).getPropertyValue('--felt').trim())
  }, [boardColour, boardMotion])
  // Warm only the active game's sheet (including Travellers) instead of decoding the full catalogue.
  useEffect(() => (script ? preloadArt(artIds(script, locale)) : undefined), [script, locale])
  const clock = store.board?.clock
  const t = store.t
  const app = t('common.appName')
  const phase = pathname.startsWith('/game/') && clock !== undefined ? phaseLabel(clock, t) : undefined
  // A saved game's page is named after its script, so two of them are told apart in the tab bar.
  const read = pathname.startsWith('/history/') ? store.games.find((game) => pathname === `/history/${game.id}`) : undefined
  // The navigator hears every edit for the document title; the stack's options stay the same object.
  const screenOptions = useMemo(() => ({ headerShown: false, title: app, contentStyle: { backgroundColor: p.felt } }), [app, p.felt])
  return (
    <VelvetColourContext value={store.settings.boardColour}>
      <Head>
        {/* The chosen language, so screen readers pick the right voice and spell-check the right dictionary. */}
        <html lang={locale} />
        {pageTags(pathname, t, phase ?? (read ? scriptName(read.script, locale) : undefined))}
      </Head>
      <Stack screenOptions={screenOptions} />
    </VelvetColourContext>
  )
}
