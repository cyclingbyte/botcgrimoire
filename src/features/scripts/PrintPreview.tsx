import type { ReactNode } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Modal } from 'react-native'

import { editionArt } from '../../content/generated/art'
import { useStore } from '../../store'
import { printBacks, printBorders, printStyles } from '../../store/settings'
import type { Settings } from '../../store/settings'
import { artUri } from '../../ui/Art'
import { useBackCloses } from '../../ui/back'
import { usePhone } from '../../ui/breakpoint'
import { Button, IconButton } from '../../ui/Button'
import { Frieze } from '../../ui/Frieze'
import { Icon } from '../../ui/icons'
import { grain, InkTexture } from '../../ui/InkTexture'
import { PaperTexture } from '../../ui/PaperTexture'
import { palette } from '../../ui/theme'
import { logoFromFile } from './image'
import { PrintPages } from './PrintPages'
import type { PrintableScript } from './PrintPages'
import { printPaper } from './printPaper'
import { previewStyle } from './previewStyle'

type Choice = typeof printStyles[number] | typeof printBorders[number] | typeof printBacks[number]

function Options<T extends Choice>({ label, items, value, change, sample }: {
  label: string; items: readonly T[]; value: T; change: (item: T) => void; sample?: (item: T) => ReactNode
}) {
  const { t } = useStore()
  const phone = usePhone()
  if (phone) return <label>{label}
    <select value={value} onChange={event => change(event.target.value as T)}>
      {items.map(item => <option key={item} value={item}>{t(`scripts.print_${item}`)}</option>)}
    </select>
  </label>
  return <fieldset>
    <legend>{label}</legend>
    {items.map(item => <label key={item}>
      <input type="radio" name={items[0]} value={item} checked={value === item} onChange={() => change(item)} />
      {sample?.(item)}
      <span>{t(`scripts.print_${item}`)}</span>
    </label>)}
  </fieldset>
}

export function PrintPreview({ sheet, onClose }: { sheet: PrintableScript; onClose: () => void }) {
  const { t, settings, setSettings } = useStore()
  const phone = usePhone()
  const { printStyle: design = 'village', printBorder: border = 'ornate', printBack: back = 'aid' } = settings
  const [zoom, setZoom] = useState(false)
  useBackCloses(true)
  const [pages, setPages] = useState(0)
  const [logo, setLogo] = useState<string>()
  const [image, setImage] = useState<string>()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const bed = useRef<HTMLDivElement>(null)
  // Reuse the reader's resolved logo. A linked logo can be missing at the table.
  const [original] = useState(() => {
    const img = document.querySelector<HTMLImageElement>('#script-sheet-logo img')
    if (img?.naturalWidth) return img.src
    const uri = sheet.logo && artUri(sheet.logo)
    return uri && !/^https?:/i.test(uri) ? uri : artUri(editionArt.custom!)
  })

  const refresh = () => {
    setPages(0)
    setError(false)
    setRevision(n => n + 1)
  }

  const change = (patch: Partial<Settings>) => {
    setSettings(patch)
    refresh()
  }

  useLayoutEffect(() => {
    const el = bed.current!
    const scale = () => {
      const w = el.clientWidth - 32
      const h = el.clientHeight - 32
      const cols = !zoom && pages > 1 && w > 750 ? 2 : 1
      const width = zoom ? Math.min(1100, Math.max(794, w)) :
        Math.min((w - (cols - 1) * 16) / cols, Math.max(340, h * 210 / 297))
      el.style.setProperty('--pw', width + 'px')
      el.style.setProperty('--zoom', String(width / (210 * 96 / 25.4)))
      el.style.setProperty('--columns', String(cols))
    }
    const observer = new ResizeObserver(scale)
    observer.observe(el)
    scale()
    return () => observer.disconnect()
  }, [zoom, pages])

  const upload = (kind: 'logo' | 'image', value: string | undefined, set: (uri?: string) => void) => {
    const pick = kind === 'logo' ? t('scripts.chooseLogo') : t('scripts.chooseImage')
    const remove = kind === 'logo' ? t('scripts.removeLogo') : t('scripts.removeImage')
    const disabled = busy || (kind === 'image' && back === 'front')
    const read = async (file: File) => {
      setBusy(true)
      try {
        set(await logoFromFile(file, kind === 'logo' ? { width: 720, height: 720 } : { width: 1800, height: 1800 }))
        refresh()
      } catch {
        setError(true)
      } finally {
        setBusy(false)
      }
    }
    return <div>
      <input id={'print-' + kind} type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label={pick}
        onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void read(file)
        }} />
      <Button surface="paper" variant="text" disabled={disabled} icon={value ? 'close' : 'add'} label={value ? remove : pick}
        onPress={() => {
          if (!value) document.getElementById('print-' + kind)?.click()
          else { set(undefined); refresh() }
        }} />
    </div>
  }

  const preview = t('scripts.printPreview')
  const zoomLabel = zoom ? t('scripts.printFit') : t('scripts.printZoom')
  const duplex = back === 'cover' || (back === 'aid' && pages === 2)
  return <Modal visible transparent animationType="none" aria-label={preview} onRequestClose={onClose}>
    <div id="print-preview">
      <style>{printPaper + previewStyle}</style>
      <div className="print-bar">
        <Frieze />
        <InkTexture />
        <IconButton label={t('common.back')} icon="back" onPress={onClose} />
        <h1>{preview}</h1>
        {phone
          ? <IconButton icon={zoom ? 'minus' : 'search'} label={zoomLabel} onPress={() => setZoom(!zoom)} />
          : <Button icon={zoom ? 'minus' : 'search'} variant="text" label={zoomLabel} onPress={() => setZoom(!zoom)} />}
        <Button label={t('scripts.print')} variant="primary" icon="print" disabled={pages <= 0 || busy}
          onPress={() => window.print()} />
      </div>
      <div className="print-main">
        <div className="print-options">
          <PaperTexture page />
          <div className="print-fields">
            <Options label={t('scripts.printStyle')} items={printStyles} value={design}
              change={printStyle => change({ printStyle, ...(printStyle === 'classic' ? { printBorder: 'none' } : design === 'classic' ? { printBorder: 'ornate' } : {}) })}
              sample={style => style === 'classic'
                ? <div className="sample plain"><Icon name="script" color={palette.inkMuted} size={22} /></div>
                : <img alt="" className="sample" src={'/print/' + style + '-heading.svg'} />} />
            <Options label={t('scripts.printBorder')} items={printBorders} value={border} change={printBorder => change({ printBorder })} />
            <Options label={t('scripts.printBack')} items={printBacks} value={back} change={printBack => change({ printBack })} />
          </div>
          <div className="print-uploads">
            {upload('logo', logo, setLogo)}
            {upload('image', image, setImage)}
          </div>
          {error && <div role="alert">{t('scripts.imageUnreadable')}</div>}
        </div>
        <div className="print-workspace" style={{ backgroundImage: grain }}>
          <div className="print-info" role="status">
            {pages > 0 ? <><b>A4 · {t('scripts.printPages', { count: pages })}</b>{duplex && <span>{t('scripts.printDuplex')}</span>}</> :
              pages === 0 ? t('common.loading') : t('scripts.printFailed')}
            {sheet.notice && <span>{sheet.notice}</span>}
          </div>
          <div ref={bed} className="print-bed" data-ready={pages > 0}>
            <PrintPages key={revision} sheet={sheet} design={design} border={border} back={back}
              logo={logo ?? original} image={image} onReady={setPages} />
          </div>
        </div>
      </div>
    </div>
  </Modal>
}
