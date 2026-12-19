// Feedback goes by email, which needs no account, or to the GitHub bug form for those who have
// one. Both carry what a report needs: the build, the language and the device. Feedback sends
// nothing itself: the mail app or GitHub shows every word before it leaves (docs/app.md).
import { useEffect, useState } from 'react'

import type { Locale, Translate } from '../../content'
import { browserName, isInstalled, watchBuildVersion } from '../../store'

export const contactAddress = 'botcgrim@cyclingbyte.de'
export const repository = 'https://github.com/cyclingbyte/botcgrimoire'

// What the device says about itself when the person writes.
export interface Device {
  readonly version?: string
  readonly locale: Locale
  readonly installed: boolean
  readonly width: number
  readonly height: number
  readonly browser: string
}

// Read when the person presses, so the size is the window's at that moment.
export const thisDevice = (locale: Locale, version: string | undefined): Device => ({
  ...(version ? { version } : {}),
  locale,
  installed: isInstalled(),
  width: window.innerWidth,
  height: window.innerHeight,
  browser: browserName(navigator.userAgent),
})

// A mailto body breaks lines with CRLF (RFC 6068). The blank lines on top are where the message
// goes, since a mail app puts the cursor there; the details sit below a signature rule, on one
// line so they read as a footnote rather than a form. Installed is said only when it is true.
export const feedbackMail = (t: Translate, device: Device): string => {
  const details = [
    device.version ? t('common.version', { version: device.version }) : undefined,
    device.locale,
    device.browser,
    `${device.width}×${device.height}`,
    device.installed ? t('common.feedbackInstalled') : undefined,
  ].filter(Boolean).join(' · ')
  const body = ['', '', '', '-- ', details].join('\r\n')
  return `mailto:${contactAddress}?subject=${encodeURIComponent(t('common.feedbackSubject'))}&body=${encodeURIComponent(body)}`
}

// GitHub fills an issue form's fields from query parameters named by their ids, which
// .github/ISSUE_TEMPLATE/bug_report.yml sets. The form is in English, so these values are too.
export const bugReport = (device?: Device, languageName?: string): string => {
  const fields = new URLSearchParams({ template: 'bug_report.yml' })
  if (device) {
    if (device.version) fields.set('version', device.version)
    fields.set('device', `${device.installed ? 'Installed app' : 'Browser tab'}, ${device.width} x ${device.height}, ${device.browser}`)
    if (languageName) fields.set('language', languageName)
  }
  return `${repository}/issues/new?${fields}`
}

// The running build, as its service worker names it (store/device.ts). A page no worker controls
// yet has none.
export const useBuildVersion = (): string | undefined => {
  const [version, setVersion] = useState<string>()
  useEffect(() => watchBuildVersion(setVersion), [])
  return version
}
