// Device preferences are independent of saved games (docs/store.md).
import type { BoardColour, Locale } from '../content'
import { boardColours, locales } from '../content'

export const printStyles = ['village', 'dial', 'damask', 'woodland', 'classic'] as const
export const printBorders = ['ornate', 'fine', 'none'] as const
export const printBacks = ['aid', 'cover', 'front', 'only'] as const

export interface Settings {
  readonly locale: Locale
  readonly boardColour: BoardColour
  readonly boardMotion?: boolean
  readonly printStyle?: typeof printStyles[number]
  readonly printBorder?: typeof printBorders[number]
  readonly printBack?: typeof printBacks[number]
  readonly hints?: Hints // the board's tour, once the person has seen a step of it
}

// The tour's steps the person has been shown, by name, and whether they asked for no more.
export interface Hints {
  readonly seen: readonly string[]
}

const hintsOf = (raw: unknown): Hints | undefined => {
  if (typeof raw !== 'object' || raw === null) return undefined
  const { seen } = raw as { readonly seen?: unknown }
  if (!Array.isArray(seen)) return undefined
  return { seen: seen.filter((step): step is string => typeof step === 'string') }
}
const withHints = (hints: Hints | undefined): { readonly hints?: Hints } => hints ? { hints } : {}

// The bundled locale for a browser language tag: the exact tag, else the same language. Spanish
// from anywhere but Spain reads the Latin American translation, and Norwegian reads Bokmål.
const matchLocale = (tag: string): Locale | undefined => {
  const lower = tag.toLowerCase()
  const exact = locales.find((l) => l.toLowerCase() === lower)
  if (exact) return exact
  const [language = '', region] = lower.split('-')
  if (language === 'es' && region && region !== 'es' && locales.includes('es-419')) return 'es-419'
  const base = ['no', 'nb', 'nn'].includes(language) ? 'nb' : language
  return locales.find((l) => l.toLowerCase().split('-')[0] === base)
}

// The first of the browser's languages that we have, English otherwise: a reader who lists
// Portuguese, then Spanish, reads Spanish rather than English.
const browserLocale = (): Locale => {
  if (typeof navigator === 'undefined') return 'en'
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const tag of tags) {
    const found = matchLocale(tag)
    if (found) return found
  }
  return 'en'
}

// The export and the first browser render must match: English, or the language of a page that
// has one. The device's locale is applied after mount.
export const defaultSettings = (page?: Locale): Settings => ({ locale: page ?? 'en', boardColour: 'burgundy' })

// Before themes, a device could combine any cloth with any scene. Keep a matching
// landscape first, otherwise use the old cloth. The dial and plum have no theme.
type SavedSettings = Omit<Partial<Settings>, 'boardColour'> & { boardScene?: unknown; boardColour?: unknown }

const themeOf = (saved?: SavedSettings): BoardColour => {
  if (saved?.boardScene === 'woodland') return 'forest'
  if (saved?.boardScene === 'roofs') return 'burgundy'
  return boardColours.find(colour => colour === saved?.boardColour) ?? 'burgundy'
}

export const withDefaults = (partial: SavedSettings | undefined, page?: Locale): Settings => ({
  // A translated entry page seeds a first visit; the root follows the browser. Saved choices win.
  locale: locales.find((l) => l === partial?.locale) ?? (page === 'en' ? undefined : page) ?? browserLocale(),
  boardColour: themeOf(partial),
  ...(typeof partial?.boardMotion === 'boolean' ? { boardMotion: partial.boardMotion } : {}),
  ...(partial?.printStyle && printStyles.includes(partial.printStyle) ? { printStyle: partial.printStyle } : {}),
  ...(partial?.printBorder && printBorders.includes(partial.printBorder) ? { printBorder: partial.printBorder } : {}),
  ...(partial?.printBack && printBacks.includes(partial.printBack) ? { printBack: partial.printBack } : {}),
  // A record of an unexpected shape reads as none, so the tour plays again rather than breaks.
  ...withHints(hintsOf(partial?.hints)),
})
