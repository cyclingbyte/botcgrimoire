import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'

import type { Locale, Translate } from '../../content'
import { focusRingProps, isHovered } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import { Picker } from '../../ui/Picker'
import { Screen } from '../../ui/Screen'
import { Section } from '../../ui/Section'
import { font, hoverWash, palette, radius, space, touch } from '../../ui/theme'
import { AboutSection } from './AboutSection'
import { BoardAppearance } from './BoardAppearance'
import { useBuildVersion } from './feedback'
import { FeedbackSection } from './FeedbackSection'
import type { SettingsView } from './useSettings'
import { useSettings } from './useSettings'

export const SettingsScreen = () => {
  const s = useSettings()
  const { t } = s
  const version = useBuildVersion()
  const languageName = s.localeOptions.find((o) => o.selected)?.name ?? ''
  // Home's feedback link opens this screen on its group, which sits below the fold on a phone.
  const { section } = useLocalSearchParams<{ section?: string }>()
  useEffect(() => {
    if (section === 'feedback') document.getElementById('settings-feedback')?.scrollIntoView({ block: 'start' })
  }, [section])
  return (
    <Screen surface="village" title={t('common.settings')} onBack={s.back} backLabel={t('common.back')} contentMax={960}
      right={<Languages t={t} options={s.localeOptions} onChange={s.setLocale} />}>
      <style href="settings-layout" precedence="default">{css}</style>
      <div className="settings-page">
        <div className="settings-columns">
          <BoardAppearance settings={s} />
          <View style={styles.secondary}>
            <View id="settings-feedback" style={styles.feedback}>
              <Section label={t('common.feedback')}>
                <FeedbackSection t={t} locale={s.locale} languageName={languageName} version={version} />
              </Section>
            </View>
          </View>
        </div>
        <AboutSection t={t} version={version} />
      </div>
    </Screen>
  )
}

// A language's code, short unless two bundled variants share it: nb, but es and es-419. A name
// that already ends in a parenthesis takes the code inside it.
const withCode = (name: string, locale: Locale, options: SettingsView['localeOptions']) => {
  const language = locale.split('-')[0]!
  // A non-breaking hyphen keeps es-419 on one line when the name wraps.
  const code = (options.filter((o) => o.locale.split('-')[0] === language).length > 1 ? locale : language).replace('-', '\u2011')
  return name.endsWith(')') ? `${name.slice(0, -1)}, ${code})` : `${name} (${code})`
}

// The current language stays within reach even if the rest of the page is unfamiliar.
const Languages = ({ t, options, onChange }: {
  readonly t: Translate
  readonly options: SettingsView['localeOptions']
  readonly onChange: (locale: Locale) => void
}) => {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.selected)
  return (
    <>
      <Pressable {...focusRingProps()} accessibilityRole="button" aria-haspopup="dialog" accessibilityLabel={`${t('common.language')}, ${current?.name ?? ''}`}
        onPress={() => setOpen(true)}
        style={(state) => [styles.languageRow, (isHovered(state) || state.pressed) && { backgroundColor: hoverWash.felt }]}>
        <span className="settings-letters"><Icon name="letters" color={palette.text} size={22} /></span>
        <span className="settings-language" lang={current?.locale}>{current?.name}</span>
        <Icon name="chevronDown" color={palette.text} size={16} />
      </Pressable>
      <Picker visible={open} title={t('common.language')} onClose={() => setOpen(false)} closeLabel={t('common.close')}
        rows={options.map((o) => ({ id: o.locale, name: withCode(o.name, o.locale, options), lang: o.locale }))}
        selected={current ? [current.locale] : []}
        onPick={(id) => {
          setOpen(false)
          const picked = options.find((o) => o.locale === id)
          if (picked) onChange(picked.locale)
        }} />
    </>
  )
}

const styles = StyleSheet.create({
  secondary: { gap: space.lg, minWidth: 0 },
  // Opened from Home, the group stops a little below the top instead of under its edge.
  feedback: { scrollMarginTop: space.lg } as object,
  languageRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: touch,
    paddingHorizontal: space.xs, borderRadius: radius.control,
  },
})

const css = `
.settings-letters { margin-right: ${space.xs}px; }
.settings-language {
  max-width: min(40vw, 240px); color: ${palette.text}; font: 15px/18px ${font.body.bold};
  text-align: center; text-wrap: balance; overflow-wrap: anywhere;
}
@media (max-width: 359px) {
  .settings-letters { display: none; }
  .settings-language { font-size: 14px; }
}
.settings-page { container-type: inline-size; display: grid; gap: ${space.xl}px; }
.settings-columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: ${space.md}px; }
.settings-page > .settings-columns { row-gap: ${space.xl}px; }
.settings-page .grimoire-switch { border: 0; min-height: ${touch}px; padding: 0; }
.settings-contact {
  display: flex; flex-wrap: wrap; column-gap: ${space.lg}px; justify-content: space-between;
  font: 14px/18px ${font.body.regular};
}
.settings-contact .grimoire-link { display: flex; align-items: center; min-height: ${touch}px; color: ${palette.wine}; }
@container (min-width: 680px) {
  .settings-columns { grid-template-columns: 1.1fr 1fr; gap: ${space.xxxl}px; align-items: start; }
}
`
