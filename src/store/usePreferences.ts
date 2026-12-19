import { useCallback, useRef, useState } from 'react'

import type { Locale, Translate } from '../content'
import { isLocaleLoaded, loadLocale, t as translate } from '../content'
import { putSettings } from './db'
import type { Settings } from './settings'
import { defaultSettings } from './settings'

export const usePreferences = (page?: Locale) => {
  const [settings, setSettingsState] = useState<Settings>(() => defaultSettings(page))
  const [localeVersion, setLocaleVersion] = useState(0)
  const localeSeq = useRef(0)

  const initialize = useCallback((loaded: Settings, loadedChunk: boolean) => {
    setSettingsState(loaded)
    if (loadedChunk) setLocaleVersion(v => v + 1)
  }, [])

  const setSettings = useCallback((patch: Partial<Settings>) => {
    const commit = (loadedChunk: boolean) => {
      setSettingsState(current => ({ ...current, ...patch }))
      void putSettings(patch).catch(() => {})
      if (loadedChunk) setLocaleVersion((v) => v + 1)
    }
    if (patch.locale && !isLocaleLoaded(patch.locale)) {
      const seq = ++localeSeq.current
      void loadLocale(patch.locale).catch(() => {}).then(() => {
        if (localeSeq.current === seq) commit(true)
      })
      return
    }
    if (patch.locale) localeSeq.current++
    commit(false)
  }, [])

  const locale: Locale = settings.locale
  const t = useCallback<Translate>((key, values) => {
    void localeVersion
    return translate(locale, key, values)
  }, [locale, localeVersion])
  return { settings, setSettings, initialize, localeVersion, t }
}
