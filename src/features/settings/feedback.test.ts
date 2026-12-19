import { readFileSync } from 'node:fs'

import { t } from '../../content'
import type { Device } from './feedback'
import { bugReport, feedbackMail } from './feedback'

const phone: Device = { version: '64d1dcc', locale: 'fr', installed: true, width: 390, height: 844, browser: 'Safari 18, iOS' }
const fr = t.bind(null, 'fr')
const en = t.bind(null, 'en')

const mail = (link: string) => {
  const url = new URL(link)
  return { to: url.pathname, subject: url.searchParams.get('subject'), body: url.searchParams.get('body') ?? '' }
}

describe('feedback', () => {
  test('the email leaves room to write on top and puts the device on one line below, in the app language', () => {
    const { to, subject, body } = mail(feedbackMail(fr, phone))
    expect(to).toBe('botcgrim@cyclingbyte.de')
    expect(subject).toBe('Retour sur BotC Grimoire')
    expect(body.split('\r\n')).toEqual(['', '', '', '-- ', 'Version 64d1dcc · fr · Safari 18, iOS · 390×844 · appli installée'])
  })

  test('a tab no worker controls yet leaves out the version and says nothing of installation', () => {
    const { version: _, ...tab } = phone
    const { body } = mail(feedbackMail(en, { ...tab, locale: 'en', installed: false }))
    expect(body.split('\r\n').at(-1)).toBe('en · Safari 18, iOS · 390×844')
  })

  test('the bug form link fills the fields bug_report.yml names', () => {
    const fields = new URL(bugReport(phone, 'Français')).searchParams
    expect(Object.fromEntries(fields)).toEqual({
      template: 'bug_report.yml',
      version: '64d1dcc',
      device: 'Installed app, 390 x 844, Safari 18, iOS',
      language: 'Français',
    })
    const form = readFileSync(new URL('../../../.github/ISSUE_TEMPLATE/bug_report.yml', import.meta.url), 'utf8')
    for (const id of ['version', 'device', 'language']) expect(form).toMatch(new RegExp(`^    id: ${id}$`, 'm'))
    // Before the page is live it is the plain form, as the export drew it.
    expect(bugReport()).toBe('https://github.com/cyclingbyte/botcgrimoire/issues/new?template=bug_report.yml')
  })
})
