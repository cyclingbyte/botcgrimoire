import { memo, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { CharacterId } from '../../content'
import { themes } from '../../content'
import { communityArt } from '../../content/generated/art'
import { artUri } from '../../ui/Art'
import { Icon } from '../../ui/icons'
import type { IconName } from '../../ui/icons'
import { grain } from '../../ui/InkTexture'
import { BellTower, FallingLeaves, Fireflies, Flock, Lantern, Scenery, Starlight } from '../../ui/Scenery'
import { PageEnter } from '../../ui/Screen'
import { Token } from '../../ui/Token'
import { useLayoutViewport } from '../../ui/Viewport'
import { VelvetColourContext } from '../../ui/Velvet'
import { Village } from '../../ui/Village'
import { About } from './About'
import { JoinTown } from './JoinTown'
import { NewsSheet } from './News'
import { useHome } from './useHome'
import './home.css'

type Scene = (typeof themes)[keyof typeof themes]

const Landscape = memo(function Landscape({ scene }: { scene: Scene }) {
  return <Scenery className="landscape">
    <span className="heavens" />
    {scene === 'village' && <>
      <Starlight />
      <Flock className="high-flight" />
      <span className="panorama"><Village cover /></span>
    </>}
    {scene === 'belfry' && <>
      <Starlight />
      <BellTower />
      <span className="roofs" />
    </>}
    {scene === 'woodland' && <>
      <span className="wood" />
      <span className="glow" />
      <Lantern />
      <Lantern far />
      <FallingLeaves />
      <Fireflies />
    </>}
    <span className="haze" />
    {scene !== 'woodland' && <span className="motes">{Array.from({ length: 18 }, (_, i) =>
      <i key={i} style={{ left: (i * 47.31 % 100) + '%', top: (26 + i * 31.7 % 74) + '%',
        animationDelay: -i * .71 + 's', animationDuration: (6 + i % 7) + 's' }} />)}</span>}
  </Scenery>
})

// A translation or a long script name can take another line. Only the fan
// shrinks to fit the space left by the buttons.
const Fan = memo(function Fan({ characters, visit, onDeal }: {
  characters: readonly CharacterId[]
  visit: number
  onDeal: (visit: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const fit = () => node.style.setProperty('--fan-scale', String(Math.min(node.clientWidth / 250, node.clientHeight / 185)))
    const resize = new ResizeObserver(fit)
    resize.observe(node)
    fit()
    return () => resize.disconnect()
  }, [])
  useEffect(() => {
    let live = true
    const images = [...(ref.current?.querySelectorAll('img') ?? [])]
    void Promise.all(images.map(image => image.decode().catch(() => {}))).then(() => { if (live) onDeal(visit) })
    return () => { live = false }
  }, [characters, visit, onDeal])
  return <div aria-hidden className="cards" ref={ref}>
    <div key={visit} className="fan">
      {characters.map((id, i) => <div key={id} className="disc"><Token character={id} size={i === 2 ? 145 : 126} /></div>)}
    </div>
  </div>
})

const emblem = <svg aria-hidden className="emblem" viewBox="-130 -11 260 22" fill="currentColor">
  <path d="M-129 0L-34-.75 -23 0 -34 .75ZM129 0L34-.75 23 0 34 .75Z" />
  <path d="M-18-3l2.2 3-2.2 3-2.2-3ZM18-3l2.2 3-2.2 3-2.2-3Z" />
  <path d="M1-9A9.1 9.1 0 1 0 8.5 4 8.2 8.2 0 0 1 1-9ZM5-8Q5-4 9-4 5-4 5 0 5-4 1-4 5-4 5-8Z" />
</svg>

const MenuKey = memo(function MenuKey({ name, icon, hint, action, dialog, kind, aria }: {
  name: string
  icon: IconName
  hint?: string | undefined
  action: () => void
  dialog?: boolean
  kind: 'play' | 'another' | 'join' | 'library' | 'past' | 'options'
  aria?: string | undefined
}) {
  return <button type="button" className={'key ' + kind} onClick={action} aria-haspopup={dialog ? 'dialog' : undefined}
    aria-label={aria ?? name}>
    <Icon name={icon} color="currentColor" />
    <span>{name}{hint && <small>{hint}</small>}</span>
    {kind !== 'play' && <Icon name="chevronRight" color="currentColor" size={18} />}
  </button>
})

export function HomeScreen() {
  const scene = themes[useContext(VelvetColourContext)]
  const home = useHome()
  const { t, current, ready, artwork, newcomer } = home
  const { width, height } = useLayoutViewport()
  const insets = useSafeAreaInsets()
  const available = height - insets.top - insets.bottom
  const side = width >= 520 && available < 590 && width > height
  const wide = !side && width >= 900
  const join = !width || available >= (current ? (side ? 382 : 578) : (side ? 344 : 530))
  const badge = !width || available >= (side ? 554 : 702)
  const about = useRef<HTMLDialogElement>(null)
  const [nudge, setNudge] = useState(true)
  const [dealt, setDealt] = useState<number>()
  const showAbout = () => about.current?.showModal()
  const name = t('common.appName')
  const split = name.indexOf(' ')
  const resume = t('common.resumeGame')
  const newGame = <MenuKey kind={current ? 'another' : 'play'} icon={current ? 'add' : 'play'} name={t('common.newGame')} action={home.newGame} />
  const visible = width > 0 && ready && dealt !== undefined
  return <PageEnter>
    <div className={'home-cover cover-' + scene + (visible ? ' is-ready' : '') + (side ? ' side' : wide ? ' wide' : '')}
      data-current={!!current} data-dealt={dealt !== undefined && dealt === artwork?.visit}
      style={{ '--fiber': grain } as CSSProperties}>
      <Landscape scene={scene} />
      <div className="texture" aria-hidden />
      <div className="felt-edges" aria-hidden />
      <div className="sheet">
        <header className="identity">
          {ready && artwork && <Fan characters={artwork.characters} visit={artwork.visit} onDeal={setDealt} />}
          <h1 aria-label={name}>{scene === 'belfry' && split > 0 ? <><span>{name.slice(0, split)}</span> {name.slice(split + 1)}</> : name}</h1>
          {emblem}
        </header>
        <div className="controls" style={{ visibility: ready ? 'visible' : 'hidden' }}>
          {current && <MenuKey kind="play" icon="play" name={resume} aria={resume + ', ' + current.a11y}
            action={home.resume} hint={current.detail} />}
          {newGame}
          <nav className={wide || scene === 'village' ? 'shortcuts' : undefined}>
            {join && <MenuKey kind="join" icon="village" name={t('town.joinTitle')} hint={t('town.joinHint')} action={home.joinTown} dialog />}
            <MenuKey kind="library" icon="scroll" name={t('common.scripts')} hint={t('common.scriptsHint')} action={home.openScripts} />
            <MenuKey kind="past" icon="archive" name={t('common.history')} action={home.openHistory} />
            <MenuKey kind="options" icon="settings" name={t('common.settings')} action={home.openSettings} />
          </nav>
        </div>
      </div>
      {badge && ready && <footer>
        <img src={artUri(communityArt['ccc-parchment']!)} alt={t('common.unofficial')} />
        <button type="button" aria-label={t('home.about')} aria-haspopup="dialog" onClick={showAbout}>
          <Icon name="info" color="currentColor" size={18} />{newcomer && <span>{t('home.about')}</span>}
        </button>
        {!newcomer && <button type="button" aria-label={t('common.feedback')} onClick={home.openFeedback}>
          <Icon name="mail" color="currentColor" size={18} /><span>{t('common.feedback')}</span>
        </button>}
      </footer>}
      {ready && (newcomer && nudge ? visible && <div className="intro">
        <button type="button" aria-haspopup="dialog" onClick={() => { setNudge(false); showAbout() }}>
          <Icon name="info" color="currentColor" size={18} />{t('home.nudge')}
        </button>
        <button type="button" aria-label={t('common.close')} onClick={() => setNudge(false)}>
          <Icon name="close" color="currentColor" size={19} />
        </button>
      </div> : <button type="button" className="news" aria-label={t('home.news')} onClick={home.openNews} aria-haspopup="dialog">
        <Icon name="news" color="currentColor" size={18} />{t('home.news')}
      </button>)}
    </div>
    <JoinTown visible={width > 0 && home.joining} t={t} onJoin={home.enterTown} onClose={home.closeJoin} />
    <NewsSheet visible={home.newsOpen} t={t} locale={home.locale} onClose={home.closeNews} />
    <About t={t} dialog={about} />
  </PageEnter>
}
