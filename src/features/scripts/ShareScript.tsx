// Sharing a custom script (docs/app.md, Scripts). Opening the window gives the script's link: the
// script file goes to the site, images included, and comes back to whoever opens the link, shown
// as a QR code for a phone across the table, copied, or handed to the device's share sheet. The
// link needs a connection; the file never does, and is always offered.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { CustomScript, UiKey } from '../../content'
import { scriptFile } from '../../content'
import { serializeScript, useStore } from '../../store'
import { isWeb } from '../../store/browser'
import { hasEmbeddedArt, hasEmbeddedLogo } from '../../store/scriptLink'
import type { ShareFailure, SharedLink } from '../../store/scriptShare'
import { deleteScriptLinks, linkForScript } from '../../store/scriptShare'
import { shortLinkPath } from '../../store/scriptShareProtocol'
import { publicOrigin } from '../../store/server'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { hairline, palette, space, type } from '../../ui/theme'
import { fileName } from './compose'

const ShareQr = lazy(() => import('./qrLazy').then((m) => ({ default: m.ShareQr })))

export interface ShareScriptProps {
  readonly visible: boolean
  readonly script: CustomScript
  readonly onClose: () => void
  readonly onExport: () => void
}

const canShare = isWeb && typeof navigator.share === 'function'

const failureWords: Readonly<Record<ShareFailure, UiKey>> = {
  offline: 'scripts.shortOffline', tooLarge: 'scripts.shortTooLarge', busy: 'scripts.shortBusy', refused: 'scripts.shortRefused',
}

// What the window knows about the link of the file in front of it: the link, why there is none,
// or that the Storyteller just deleted it. Nothing yet while the site is asked.
type Answer = { readonly file: string } & (
  | { readonly link: SharedLink }
  | { readonly failure: ShareFailure }
  | { readonly deleted: true }
)

export const ShareScript = ({ visible, script, onClose, onExport }: ShareScriptProps) => {
  const { t } = useStore()
  const p = palette
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const art = useMemo(() => hasEmbeddedArt(script), [script])
  const logo = useMemo(() => hasEmbeddedLogo(script), [script])
  // The file as it is deposited. An edited script is another file, with a link of its own.
  const deposit = useMemo(() => JSON.stringify(scriptFile(script)), [script])
  const [answer, setAnswer] = useState<Answer | undefined>(undefined)
  const [attempt, setAttempt] = useState(0)
  const [deleting, setDeleting] = useState<'no' | 'asked' | 'yes' | 'failed'>('no')
  // Each opening asks afresh, and the window keeps what it showed while it fades out.
  const [wasVisible, setWasVisible] = useState(visible)
  if (visible !== wasVisible) {
    setWasVisible(visible)
    if (visible) setAnswer(undefined)
  }
  const known = answer?.file === deposit ? answer : undefined
  const short = known && 'link' in known ? known.link : undefined

  // Opening the window is asking for the link: the one this device already made for this file,
  // or a new one.
  useEffect(() => {
    if (!visible || !isWeb) return
    let live = true
    // A page that is not secure has no fingerprint to find the link by: no link is made there.
    void linkForScript(deposit, script.name).catch((): ShareFailure => 'busy').then((made) => {
      if (live) setAnswer(typeof made === 'string' ? { file: deposit, failure: made } : { file: deposit, link: made })
    })
    return () => {
      live = false
    }
  }, [visible, deposit, script.name, attempt])
  useEffect(() => {
    if (copied !== 'yes') return
    const timer = setTimeout(() => setCopied('no'), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const close = () => {
    setCopied('no')
    setDeleting('no')
    onClose()
  }
  const again = () => {
    setAnswer(undefined)
    setAttempt(attempt + 1)
  }

  const shortLink = short && isWeb ? `${publicOrigin()}${shortLinkPath(short.code)}` : undefined

  // Without a secure page or the permission there is no clipboard; the link is shown either way,
  // to select by hand.
  const copy = () => {
    if (shortLink === undefined) return
    try {
      navigator.clipboard.writeText(shortLink).then(() => setCopied('yes'), () => setCopied('failed'))
    } catch {
      setCopied('failed')
    }
  }
  // Cancelling the share sheet rejects too; there is nothing to say about a change of mind.
  const share = () => {
    if (shortLink !== undefined) navigator.share({ title: script.name, url: shortLink }).catch(() => undefined)
  }
  // The file is the script whole, with no site in between. Where the browser can hand a file to
  // the share sheet, a script with images of its own goes to a chat app in one step; elsewhere
  // Export downloads it. Not every browser shares a JSON file, so it is asked.
  const file = useMemo(
    () => (canShare && (art || logo) ? new File([serializeScript(script)], fileName(script.name), { type: 'application/json' }) : undefined),
    [script, art, logo],
  )
  const canShareFile = file !== undefined && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  const shareFile = () => {
    if (file !== undefined) navigator.share({ title: script.name, files: [file] }).catch(() => undefined)
  }

  // Deleting cuts the link for everyone who has it, so it is asked twice. The window then offers
  // to create one again, and makes none by itself until it is next opened.
  const remove = async (gone: SharedLink) => {
    setDeleting('yes')
    if (!(await deleteScriptLinks(gone))) {
      setDeleting('failed')
      return
    }
    setAnswer({ file: deposit, deleted: true })
    setCopied('no')
    setDeleting('no')
  }

  const linkBlock = short && shortLink !== undefined ? <>
    {visible ? (
      <Suspense fallback={null}>
        <ShareQr link={shortLink} label={t('scripts.qrLabel', { name: script.name })} tooLong="" />
      </Suspense>
    ) : null}
    {copied === 'failed' ? <Text accessibilityRole="alert" style={[type.text.small, { color: p.inkMuted }]}>{t('scripts.copyFailed')}</Text> : null}
    <Text selectable style={[type.text.small, styles.link, { color: p.ink }]}>{shortLink}</Text>
    <Button label={copied === 'yes' ? t('scripts.linkCopied') : t('scripts.copyLink')} icon={copied === 'yes' ? 'check' : 'link'} onPress={copy} variant="primary" surface="paper" />
    {canShare ? <Button label={t('scripts.shareLink')} icon="share" onPress={share} surface="paper" /> : null}
    {deleting === 'asked' || deleting === 'yes'
      ? <View style={styles.confirm}>
        <Text style={[type.text.small, { color: p.ink }]}>{t('scripts.shortDeleteMessage')}</Text>
        <View style={styles.row}>
          <Button label={t('common.cancel')} onPress={() => setDeleting('no')} variant="text" surface="paper" />
          <Button label={t('scripts.shortDelete')} onPress={() => void remove(short)} disabled={deleting === 'yes'} variant="danger" surface="paper" />
        </View>
      </View>
      : <Button label={t('scripts.shortDelete')} onPress={() => setDeleting('asked')} variant="dangerText" surface="paper" />}
    {deleting === 'failed' ? <Text accessibilityRole="alert" style={[type.text.body, { color: p.danger }]}>{t('scripts.shortDeleteFailed')}</Text> : null}
  </> : known === undefined ? (
    <Text accessibilityRole="status" style={[type.text.body, styles.waiting, { color: p.inkMuted }]}>{t('scripts.shortCreating')}</Text>
  ) : <>
    {'failure' in known ? <Text accessibilityRole="alert" style={[type.text.body, { color: p.danger }]}>{t(failureWords[known.failure])}</Text> : null}
    <Button label={t('scripts.shortCreate')} icon="link" onPress={again} variant="primary" surface="paper" />
  </>

  return (
    <Sheet page visible={visible} title={t('scripts.shareTitle')} onClose={close} closeLabel={t('common.close')}>
      {linkBlock}
      <View style={[styles.rule, { borderTopColor: p.inkMuted }]} />
      {canShareFile ? <Button label={t('scripts.shareFile')} icon="share" onPress={shareFile} surface="paper" /> : null}
      <Button label={t('scripts.export')} icon="script" onPress={onExport} surface="paper" />
    </Sheet>
  )
}

const styles = StyleSheet.create({
  rule: { borderTopWidth: hairline },
  link: { textAlign: 'center', wordBreak: 'break-all' } as object,
  waiting: { textAlign: 'center', paddingVertical: space.lg },
  confirm: { gap: space.sm },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
})
