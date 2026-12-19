import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Locale } from '../content'
import { boardColours } from '../content'

import { defaultSettings, withDefaults } from './settings'

afterEach(() => vi.unstubAllGlobals())

describe('settings at startup', () => {
  it('renders the same defaults regardless of the export machine or browser language', () => {
    vi.stubGlobal('navigator', { language: 'fr-FR' })
    expect(defaultSettings()).toEqual({ locale: 'en', boardColour: 'burgundy' })
    vi.stubGlobal('navigator', { language: 'en-US' })
    expect(defaultSettings()).toEqual({ locale: 'en', boardColour: 'burgundy' })
  })

  it('renders a language\'s own page in that language from the first render', () => {
    vi.stubGlobal('navigator', { language: 'en-US' })
    expect(defaultSettings('fr')).toEqual({ locale: 'fr', boardColour: 'burgundy' })
  })

  it('uses a translated Home only when no supported locale was saved', () => {
    vi.stubGlobal('navigator', { language: 'fr-FR' })
    expect(withDefaults(undefined, 'de').locale).toBe('de')
    expect(withDefaults({ locale: 'xx' as Locale }, 'de').locale).toBe('de')
    expect(withDefaults({ locale: 'en' }, 'de').locale).toBe('en')
    expect(withDefaults({ locale: 'fr' }, 'en').locale).toBe('fr')
    expect(withDefaults(undefined, 'en').locale).toBe('fr')
  })

  it('uses the browser language after loading when no locale was saved', () => {
    vi.stubGlobal('navigator', { language: 'fr-CA' })
    expect(withDefaults(undefined)).toEqual({ locale: 'fr', boardColour: 'burgundy' })
    expect(withDefaults({})).toEqual({ locale: 'fr', boardColour: 'burgundy' })
    vi.stubGlobal('navigator', { language: 'it-IT' })
    expect(withDefaults(undefined).locale).toBe('en')
  })

  it('takes the first of the browser\'s languages that the app has', () => {
    vi.stubGlobal('navigator', { language: 'pt-BR', languages: ['pt-BR', 'pt', 'es-MX', 'en'] })
    expect(withDefaults(undefined).locale).toBe('es-419')
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US', 'fr-FR'] })
    expect(withDefaults(undefined).locale).toBe('en')
  })

  it.each([
    ['de-AT', 'de'], ['es-ES', 'es'], ['es', 'es'], ['es-MX', 'es-419'], ['es-419', 'es-419'], ['pl-PL', 'pl'],
    ['sv-FI', 'sv'], ['fi', 'fi'], ['hu-HU', 'hu'], ['nb-NO', 'nb-NO'], ['no', 'nb-NO'], ['nn-NO', 'nb-NO'], ['EN-gb', 'en'],
    ['ca-ES', 'ca'], ['ja-JP', 'ja'], ['ko-KR', 'ko'], ['ru-RU', 'ru'], ['th-TH', 'th'], ['zh-CN', 'zh-Hans'], ['zh-Hans-SG', 'zh-Hans'],
  ])('reads the browser language %s as %s', (language, locale) => {
    vi.stubGlobal('navigator', { language })
    expect(withDefaults(undefined).locale).toBe(locale)
  })

  it('treats a saved locale the app no longer bundles as unset', () => {
    vi.stubGlobal('navigator', { language: 'fr-FR' })
    expect(withDefaults({ locale: 'xx' as Locale }).locale).toBe('fr')
  })

  it('keeps a saved locale in preference to the browser defaults', () => {
    vi.stubGlobal('navigator', { language: 'fr-FR' })
    expect(withDefaults({ locale: 'en' })).toEqual({ locale: 'en', boardColour: 'burgundy' })
  })

  it('drops obsolete preferences while retaining the saved locale and board colour', () => {
    const saved = { locale: 'fr', boardColour: 'midnight', obsoletePreference: true } as const
    expect(withDefaults(saved)).toEqual({ locale: 'fr', boardColour: 'midnight' })
  })
})

it.each(boardColours)('restores the saved %s theme', (boardColour) => {
  expect(withDefaults({ boardColour }).boardColour).toBe(boardColour)
})

it('keeps only the print choices the preview still offers', () => {
  const saved = { printStyle: 'dial', printBorder: 'fine', printBack: 'cover' } as const
  expect(withDefaults(saved)).toMatchObject(saved)
  expect(withDefaults({ ...saved, printStyle: 'unknown' as typeof saved.printStyle })).not.toHaveProperty('printStyle')
})

it('uses burgundy for an unsupported saved colour', () => {
  expect(withDefaults({ boardColour: 'unknown' }).boardColour).toBe('burgundy')
})

it.each([
  ['woodland', 'burgundy', 'forest'],
  ['roofs', 'midnight', 'burgundy'],
  ['dial', 'midnight', 'midnight'],
  ['velvet', 'forest', 'forest'],
  ['dial', 'plum', 'burgundy'],
])('maps the old %s scene and %s cloth to %s without losing the motion choice', (boardScene, boardColour, expected) => {
  expect(withDefaults({ locale: 'fr', boardColour, boardScene, boardMotion: false }))
    .toEqual({ locale: 'fr', boardColour: expected, boardMotion: false })
})

it('drops unknown backgrounds and malformed motion settings', () => {
  const settings = withDefaults({ boardScene: 'unknown', boardMotion: 'off' as unknown as boolean })
  expect(settings).not.toHaveProperty('boardScene')
  expect(settings).not.toHaveProperty('boardMotion')
})

describe('the tour', () => {
  it('keeps the tour\'s record only in its own shape', () => {
    vi.stubGlobal('navigator', { language: 'en-US' })
    expect(withDefaults({ hints: { seen: ['holdToken', 3 as unknown as string] } }).hints).toEqual({ seen: ['holdToken'] })
    expect(withDefaults({ hints: { seen: [] } }).hints).toEqual({ seen: [] })
    expect(withDefaults({ hints: 'all' as unknown as { seen: string[] } })).not.toHaveProperty('hints')
  })
})
