// Sharing the town (docs/app.md, The shared town): the Storyteller's device sends the town as the
// table may see it to a relay, and any screen with the code follows it: a television, a laptop,
// each player's phone. Only a `TownView` leaves the device, built from the spectators' allowlist,
// and each player's own token goes to the one screen holding their seat. The game itself stays
// here and never waits on the network.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { BoardColour, Script, Translate } from '../../content'
import { scriptName } from '../../content'
import type { SeatId } from '../../engine'
import type { GameId } from '../../store'
import { useStore } from '../../store'
import { isWeb } from '../../store/browser'
import { publicOrigin } from '../../store/server'
import { elapsedClockStart, elapsedPlayTime, gameClock } from '../../store/gameTiming'
import { readOpenBallot, watchOpenBallot } from '../../store/openBallot'
import { boardOf, openSession } from '../../store/session'
import type { HostedTown, TownConnection, TownStatus } from '../../store/town'
import { connectTown, forgetHostedTown, readHostedTown, startHostedTown } from '../../store/town'
import type { HostMessage, TownSeat } from '../../store/townProtocol'
import { townLimits, townPagePath } from '../../store/townProtocol'
import { useBackCloses } from '../../ui/back'
import { Button, IconButton, focusRingProps } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import type { IconName } from '../../ui/icons'
import { usePresence } from '../../ui/motion'
import { Sheet } from '../../ui/Sheet'
import { TableGround, tableWords } from '../../ui/TableGround'
import { useViewport } from '../../ui/Viewport'
import { font, hairline, palette, radius, space, tabular, type } from '../../ui/theme'
import { boardView } from './board'
import type { SeatView } from './board'
import { edits } from './seat'
import { playerTokens } from './spectator'
import type { TownView } from './town'
import { sharedScript, townView } from './town'

const ShareQr = lazy(() => import('../../ui/QrCode').then(m => ({ default: m.ShareQr })))

export interface TownShare {
  readonly town?: HostedTown // set while the game is shared
  readonly status: TownStatus
  readonly watching: number // screens following, players' included
  readonly seats: readonly TownSeat[] // seats a player holds
  readonly start: () => void
  readonly stop: () => void
  readonly release: (seat: SeatId) => void
}

const noBallot = () => undefined
const noWatch = () => () => {}

// Keeps the shared town in step with the game while the board is open. Whatever the Storyteller
// does, replay included, the town shows the game as it stands. When the game is not shared,
// skip all derived views so normal board edits pay nothing for sharing.
export const useTownShare = (id: GameId): TownShare => {
  const store = useStore()
  const [town, setTown] = useState(() => readHostedTown(id))
  const [status, setStatus] = useState<TownStatus>('connecting')
  const [presence, setPresence] = useState<Pick<TownShare, 'watching' | 'seats'>>({ watching: 0, seats: [] })
  const active = town !== undefined

  const session = store.session?.game.id === id ? store.session : undefined
  const game = session?.game
  const live = useMemo(() => !active || !game ? undefined : session?.lookingAt === undefined && store.board ? store.board : boardOf(openSession(game)),
    [active, game, session?.lookingAt, store.board])
  const locale = store.settings.locale
  const colour = store.settings.boardColour
  const watchBallot = useCallback((changed: () => void) => (active ? watchOpenBallot(id, changed) : noWatch()), [active, id])
  const readBallot = useCallback(() => (active ? readOpenBallot(id) : undefined), [active, id])
  const ballot = useSyncExternalStore(watchBallot, readBallot, noBallot)
  const seats = useMemo(() => (active && live && game ? boardView(live, game.log, locale).seats : undefined), [active, live, game, locale])
  // The play clock as the Storyteller's plaque runs it: from a start while it runs, a total once paused.
  const playStart = active && game ? elapsedClockStart(game, store.playStartedAt) : undefined
  const playTotal = useMemo(() => (active && game ? elapsedPlayTime(game, game.log, gameClock(game.log).endedAt) ?? 0 : 0), [active, game])

  // What is sent, made at the moment of sending so the clocks in it read right.
  const make = useCallback((now: number): TownView | undefined => {
    if (!active || !live || !game || !seats) return undefined
    return townView({ game: game.id, board: live, log: game.log, seats, revealed: game.revealed ?? [],
      bluffsRevealed: game.bluffsRevealed ?? false, ballot, name: scriptName(live.script, locale), colour,
      played: playStart !== undefined ? { ms: now - playStart, running: true } : { ms: playTotal, running: false },
      timer: game.dayTimer, now })
  }, [active, live, game, seats, ballot, colour, playStart, playTotal, locale])
  const owns = useMemo(() => (active && live && game && seats ? playerTokens(live, game.log, seats, game.revealed ?? []) : undefined), [active, live, game, seats])
  const script: Script | undefined = active ? game?.script : undefined

  // The latest of each, for a socket that opens or reopens to catch the relay up.
  const latest = useRef({ make, owns, script, seats })
  useEffect(() => { latest.current = { make, owns, script, seats } }, [make, owns, script, seats])
  const sent = useRef<{ town?: string; script?: Script; owns: Map<string, string> }>({ owns: new Map() })
  const connection = useRef<TownConnection | undefined>(undefined)

  const hello = useCallback((secret: string): HostMessage[] => {
    const { make, owns, script, seats } = latest.current
    const view = make(Date.now())
    sent.current = { owns: new Map(), ...(script !== undefined ? { script } : {}), ...(view ? { town: stable(view) } : {}) }
    return [
      { t: 'host', secret },
      ...(script !== undefined ? [{ t: 'script', script: sharedScript(script) } as const] : []),
      // Each seat's own token before the town, and none where this game has none yet: a town
      // played again keeps its seats, and the last game's tokens must not reach the new one.
      ...(seats ?? []).map(({ id }) => {
        const token = owns?.get(id)
        if (token !== undefined) sent.current.owns.set(id, JSON.stringify(token))
        return { t: 'own', seat: id, token: token ?? null } as const
      }),
      ...(view ? [{ t: 'town', view } as const] : []),
    ]
  }, [])

  useEffect(() => {
    if (!town || !isWeb) return
    const link = connectTown(town.code, () => hello(town.secret), message => {
      if (message.t === 'presence') {
        setPresence({ watching: message.watching, seats: message.seats })
      }
      // The code is another device's: share under a new one.
      if (message.t === 'refused') setTown(startHostedTown(id))
    }, setStatus)
    connection.current = link
    return () => { link.close(); connection.current = undefined }
  }, [town, id, hello])

  // Each change goes out once: the view when anything in it but the running clocks moves, the
  // script when the game's changes, and an own token when that seat's does.
  useEffect(() => {
    const link = connection.current
    if (!link) return
    const view = make(Date.now())
    if (!view) return
    const key = stable(view)
    if (key === sent.current.town) return
    sent.current.town = key
    link.send({ t: 'town', view })
  }, [make])
  useEffect(() => {
    const link = connection.current
    if (!link || script === undefined || script === sent.current.script) return
    sent.current.script = script
    link.send({ t: 'script', script: sharedScript(script) })
  }, [script])
  useEffect(() => {
    const link = connection.current
    if (!link || !owns) return
    const before = sent.current.owns
    for (const [seat, token] of owns) {
      const text = JSON.stringify(token)
      if (before.get(seat) === text) continue
      before.set(seat, text)
      link.send({ t: 'own', seat, token })
    }
    for (const seat of [...before.keys()]) {
      if (owns.has(seat as SeatId)) continue
      before.delete(seat)
      link.send({ t: 'own', seat, token: null })
    }
  }, [owns])

  // A player may type their name as they take a seat. It is recorded once as the Storyteller's
  // own rename, which they can change or undo like any other, and the relay is told to forget it.
  // A board looking back records nothing, so the name waits for the present.
  const { append } = store
  const present = session !== undefined && session.lookingAt === undefined ? store.board : undefined
  const named = useRef(new Set<string>())
  useEffect(() => {
    const link = connection.current
    const waiting = presence.seats.filter(each => typeof each.name === 'string')
    if (link && present) {
      for (const { seat, name = '' } of waiting) {
        const key = `${seat}:${name}`
        if (named.current.has(key)) continue
        named.current.add(key)
        const typed = name.trim().slice(0, townLimits.name)
        const found = present.seats.find(each => each.id === seat)
        if (found && typed && typed !== found.name) append(edits.renameSeat(found.id, typed))
        link.send({ t: 'named', seat })
      }
    }
    for (const key of [...named.current]) if (!waiting.some(each => `${each.seat}:${each.name}` === key)) named.current.delete(key)
  }, [presence.seats, present, append])

  // A seat held from a phone that is no longer on the board, removed, or left behind by a smaller
  // table played again, is freed, so its player can choose another.
  const freed = useRef(new Set<string>())
  useEffect(() => {
    const link = connection.current
    if (!link || !present) return
    for (const { seat } of presence.seats) {
      if (freed.current.has(seat) || present.seats.some(each => each.id === seat)) continue
      freed.current.add(seat)
      link.send({ t: 'release', seat })
    }
    for (const seat of [...freed.current]) if (!presence.seats.some(each => each.seat === seat)) freed.current.delete(seat)
  }, [presence.seats, present])

  const start = useCallback(() => setTown(readHostedTown(id) ?? startHostedTown(id)), [id])
  const stop = useCallback(() => {
    connection.current?.send({ t: 'close' })
    forgetHostedTown(id)
    setTown(undefined)
    setPresence({ watching: 0, seats: [] })
  }, [id])
  const release = useCallback((seat: SeatId) => connection.current?.send({ t: 'release', seat }), [])
  return { ...(town ? { town } : {}), status, ...presence, start, stop, release }
}

// The view as it stands, with its clocks reduced to when they started, so a clock ticking on is
// not a change worth sending.
const stable = (view: TownView): string => JSON.stringify({
  ...view,
  played: view.played.running ? { since: Math.round((Date.now() - view.played.ms) / 1000) } : view.played,
  ...(view.timer ? { timer: view.timer.running ? { until: Math.round((Date.now() + view.timer.ms) / 1000) } : view.timer } : {}),
})

export const ShareTown = ({ visible, share, seats, colour, t, onOpenWindow, onClose }: {
  readonly visible: boolean
  readonly colour: BoardColour // the board's scenery, which the code stands on
  readonly share: TownShare
  readonly seats: readonly SeatView[]
  readonly t: Translate
  readonly onOpenWindow?: (() => void) | undefined // the town in a second window on this device, where one can be had
  readonly onClose: () => void
}) => {
  const p = palette
  const { town, status } = share
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const [stopping, setStopping] = useState(false)
  useEffect(() => {
    if (copied !== 'yes') return
    const timer = setTimeout(() => setCopied('no'), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  const link = town && isWeb ? `${publicOrigin()}${townPagePath(town.code)}` : undefined
  const copy = () => {
    if (link === undefined) return
    try {
      navigator.clipboard.writeText(link).then(() => setCopied('yes'), () => setCopied('failed'))
    } catch {
      setCopied('failed')
    }
  }
  const close = () => { setStopping(false); onClose() }
  const held = share.seats.flatMap(({ seat, online }) => {
    const found = seats.find(each => each.id === seat)
    return found ? [{ id: found.id, name: found.name, online }] : []
  })
  const statusLine = status === 'open' ? t('town.watching', { count: share.watching })
    : status === 'connecting' ? t('town.connecting') : t('town.offline')

  // Asking turns the screen into the question: the code it ends, who loses the town, then the two answers.
  const question = <Sheet visible={visible && !!town && stopping} title={t('town.share')} onClose={close} closeLabel={t('common.close')} hideBehind>
    {town ? <>
      <Text role="heading" style={[type.display.title, styles.centred, { color: p.ink }]}>{t('town.stopTitle')}</Text>
      <Text aria-hidden style={[styles.code, tabular, styles.struck, { color: p.inkMuted }]}>{town.code}</Text>
      <View style={styles.facts}>
        {share.watching > 0 ? <Fact icon="screen" text={t('town.stopScreens', { count: share.watching })} /> : null}
        {held.length === 1 ? <Fact icon="player" text={t('town.stopSeat', { name: held[0]?.name ?? '' })} />
          : held.length > 1 ? <Fact icon="players" text={t('town.stopSeats', { count: held.length })} /> : null}
        <Fact icon="close" text={t('town.stopMessage')} />
      </View>
      <Button label={t('town.stop')} onPress={() => { close(); share.stop() }} variant="danger" surface="paper" />
      <Button label={t('town.keepSharing')} onPress={() => setStopping(false)} surface="paper" />
    </> : null}
  </Sheet>
  return <>
    <TableScreen visible={visible && !!town && !stopping} colour={colour} title={t('town.share')} closeLabel={t('common.close')} onClose={close}
      heading={t('town.joinTitle')}
      qr={link ? <Suspense fallback={null}>
        <View style={styles.tile}><ShareQr link={link} label={t('town.qrLabel')} tooLong="" fill /></View>
      </Suspense> : null}>
      {town ? <Text accessibilityLabel={t('town.codeLabel', { code: town.code.split('').join(' ') })}
        selectable style={[styles.code, styles.codeLarge, tabular, tableWords]}>{town.code}</Text> : null}
      <View style={styles.foot}>
        <View style={styles.keys}>
          <Button label={copied === 'yes' ? t('scripts.linkCopied') : t('scripts.copyLink')} icon={copied === 'yes' ? 'check' : 'link'} onPress={copy} />
          {onOpenWindow ? <Button label={t('town.openWindow')} icon="screen" onPress={() => { close(); onOpenWindow() }} /> : null}
        </View>
        {copied === 'failed' && link ? <Text selectable style={[type.text.small, styles.link, styles.centred, { color: p.text }]}>{link}</Text> : null}
        <Text role="status" aria-live="polite" style={[type.text.small, styles.centred, { color: status === 'open' ? p.muted : p.evilOnFelt }]}>{statusLine}</Text>
        {held.length > 0 ? <View style={styles.seats}>
          <Text style={[type.text.label, { color: p.muted }]}>{t('town.seatsTaken')}</Text>
          {held.map(seat => <SeatRow key={seat.id} name={seat.name} online={seat.online} t={t} onRelease={() => share.release(seat.id)} />)}
        </View> : null}
        <Button label={t('town.stop')} onPress={() => setStopping(true)} variant="dangerText" />
      </View>
    </TableScreen>
    {question}
  </>
}

// The share screen is turned to the table for the players to scan, so it fills the screen and the
// grimoire never shows around it. The code stands on the ground of every such screen.
const barHeight = 52

const TableScreen = ({ visible, colour, title, closeLabel, onClose, heading, qr: code, children }: {
  readonly visible: boolean
  readonly heading: string
  readonly qr: ReactNode
  readonly colour: BoardColour
  readonly title: string
  readonly closeLabel: string
  readonly onClose: () => void
  readonly children: ReactNode
}) => {
  const insets = useSafeAreaInsets()
  const viewport = useViewport()
  const { mounted, windowRef, surface, backdrop } = usePresence(visible)
  useBackCloses(visible)
  if (!mounted) return null
  // As large as the screen lets it be. Upright, the title and the code take the room over and under
  // it; on its side, the code takes the height and the rest stands beside it.
  const width = viewport.width - insets.left - insets.right
  const height = viewport.height - insets.top - insets.bottom
  const sideways = width > height * 1.2
  const qr = sideways
    ? Math.max(160, Math.min(height - barHeight - space.lg * 2, width / 2 - space.xl * 2, 440))
    : Math.max(160, Math.min(width - space.xl * 2, height * 0.42, 440))
  return <Modal visible transparent animationType="none" onRequestClose={onClose} aria-label={title}>
    <View style={[styles.screen, viewport, { pointerEvents: visible ? 'auto' : 'none' }]}>
      <div {...backdrop} style={{ backgroundColor: palette.felt, overflow: 'hidden' }}>
        <TableGround colour={colour} centreX={viewport.width / 2} />
      </div>
      <View ref={windowRef} {...surface} style={[styles.screen, viewport]}>
        <View style={[styles.bar, { minHeight: barHeight + insets.top, paddingTop: insets.top + space.xs, paddingLeft: insets.left + space.md, paddingRight: insets.right + space.xs }]}>
          <Text style={[type.text.label, styles.barTitle]}>{title}</Text>
          <IconButton icon="close" label={closeLabel} onPress={onClose} />
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.body, {
          paddingLeft: insets.left + space.lg, paddingRight: insets.right + space.lg, paddingBottom: insets.bottom + space.lg,
        }]}>
          {sideways ? <View style={styles.sideways}>
            <View style={{ width: qr }}>{code}</View>
            <View style={[styles.column, height < 500 ? styles.tight : null, { width: Math.min(360, width / 2 - space.xl) }]}>
              <Text accessibilityRole="header" style={[height < 500 ? type.display.title : type.display.hero, styles.centred, tableWords]}>{heading}</Text>
              {children}
            </View>
          </View> : <View style={[styles.column, { width: qr }]}>
            <Text accessibilityRole="header" style={[type.display.hero, styles.centred, tableWords]}>{heading}</Text>
            {code}
            {children}
          </View>}
        </ScrollView>
      </View>
    </View>
  </Modal>
}

// One thing stopping does, after a wax glyph.
const Fact = ({ icon, text }: { readonly icon: IconName; readonly text: string }) => <View style={styles.fact}>
  <Icon name={icon} color={palette.danger} />
  <Text style={[type.text.body, styles.factText, { color: palette.ink }]}>{text}</Text>
</View>

// A seat a player holds from their phone: who, whether their screen is connected, and a way to
// free the seat for someone else, such as a player who swapped phones.
const SeatRow = ({ name, online, t, onRelease }: { readonly name: string; readonly online: boolean; readonly t: Translate; readonly onRelease: () => void }) => (
  <View style={styles.seatRow}>
    <View aria-hidden style={[styles.dot, { backgroundColor: online ? palette.accent : palette.muted }]} />
    <Text style={[type.text.body, styles.seatName, { color: palette.text }]} numberOfLines={1}>
      {name}
    </Text>
    <Text style={[type.text.small, { color: palette.muted }]}>{online ? t('town.online') : t('town.away')}</Text>
    <Pressable {...focusRingProps()} accessibilityRole="button" accessibilityLabel={t('town.releaseSeat', { name })} onPress={onRelease}
      style={styles.release}>
      <Text style={[type.text.small, { color: palette.text, fontFamily: font.body.bold }]}>{t('town.release')}</Text>
    </Pressable>
  </View>
)

const styles = StyleSheet.create({
  code: { fontFamily: font.body.bold, fontSize: 40, lineHeight: 48, letterSpacing: 6, textAlign: 'center' },
  centred: { textAlign: 'center' },
  link: { wordBreak: 'break-all' } as object,
  seats: { alignSelf: 'stretch', gap: space.xs, borderTopWidth: hairline, borderTopColor: palette.line, paddingTop: space.sm },
  screen: { position: 'absolute', top: 0, left: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  barTitle: { color: palette.muted, textTransform: 'uppercase', letterSpacing: 2 },
  scroll: { flex: 1 },
  body: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingTop: space.md },
  column: { alignItems: 'center', gap: space.lg },
  sideways: { flexDirection: 'row', alignItems: 'center', gap: space.xl * 2 },
  tight: { gap: space.sm },
  // Black on white for the camera, as every QR code in the app.
  tile: { alignSelf: 'stretch', borderRadius: radius.sheet, overflow: 'hidden', backgroundColor: '#fff', boxShadow: '0 6px 28px #000b' } as object,
  codeLarge: { fontSize: 48, lineHeight: 56, letterSpacing: 10 },
  foot: { alignSelf: 'stretch', gap: space.sm, alignItems: 'center' },
  keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  seatRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40 },
  seatName: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  release: { paddingHorizontal: space.sm, paddingVertical: space.xs, borderRadius: radius.control },
  struck: { textDecorationLine: 'line-through', opacity: 0.6 },
  facts: { gap: space.sm, paddingVertical: space.sm, borderTopWidth: hairline, borderBottomWidth: hairline, borderColor: palette.parchmentShade },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  factText: { flex: 1 },
})
