import { useEffect, useState, useSyncExternalStore } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import type { Locale, Translate } from '../../content'
import { focusRingProps, isHovered } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import { TextLink } from '../../ui/TextLink'
import { hoverWash, palette, radius, space, type } from '../../ui/theme'
import { bugReport, contactAddress, feedbackMail, thisDevice } from './feedback'

// False while React hydrates the export, which has no window, and true from then on.
const subscribeNothing = () => () => {}
const useLive = () => useSyncExternalStore(subscribeNothing, () => true, () => false)

// Email comes first. Copy and the bug form each keep their own touch target.
export const FeedbackSection = ({ t, locale, languageName, version }: {
  readonly t: Translate
  readonly locale: Locale
  readonly languageName: string
  readonly version: string | undefined
}) => {
  // The bug form's link learns the device once the page is live, so it hydrates as exported.
  const device = useLive() ? thisDevice(locale, version) : undefined
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  useEffect(() => {
    if (copied !== 'yes') return
    const timer = setTimeout(() => setCopied('no'), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  const send = () => {
    window.location.href = feedbackMail(t, thisDevice(locale, version))
  }
  // A phone or computer with no mail app set up does nothing with the mail link, so the address
  // can be copied into whatever the person writes with.
  const copy = () => {
    try {
      navigator.clipboard.writeText(contactAddress).then(() => setCopied('yes'), () => setCopied('failed'))
    } catch {
      setCopied('failed')
    }
  }
  return (
    <View>
      <Pressable {...focusRingProps('paper')} accessibilityRole="button" accessibilityLabel={t('common.sendFeedback')} onPress={send}
        style={(state) => [styles.row, isHovered(state) && { backgroundColor: hoverWash.paper },
          state.pressed && { backgroundColor: palette.paperPressed }]}>
        <Icon name="mail" color={palette.wine} size={24} />
        <View style={styles.words}>
          <Text style={[type.text.strong, styles.ink]}>{t('common.sendFeedback')}</Text>
          <Text style={[type.text.detail, styles.muted]}>{t('common.feedbackLead')}</Text>
        </View>
        <Icon name="chevronRight" color={palette.wine} size={19} />
      </Pressable>
      <div className="settings-contact">
        <TextLink onPress={copy} surface="paper">{t(copied === 'yes' ? 'common.addressCopied' : 'common.copyAddress')}</TextLink>
        <TextLink href={device ? bugReport(device, languageName) : bugReport()} external surface="paper">{t('common.feedbackGithub')}</TextLink>
      </div>
      {copied === 'failed' ? (
        <View accessibilityRole="alert" style={styles.failed}>
          <Text style={[type.text.small, styles.muted]}>{t('common.copyAddressFailed')}</Text>
          <Text selectable style={[type.text.body, styles.ink]}>{contactAddress}</Text>
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  muted: { color: palette.inkMuted },
  ink: { color: palette.ink },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52,
    paddingVertical: space.xs, borderRadius: radius.control,
  },
  words: { flex: 1, minWidth: 0 },
  failed: { gap: space.xs },
})
