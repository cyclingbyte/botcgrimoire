// A shared town followed from another screen (docs/app.md, The shared town): a television, a
// laptop, or a player's phone over a video call. It draws only what the relay hands on, the
// town as the table may see it and, for a screen that holds a seat, that player's own token.
// A player keeps their own grimoire of the town here, edited with the Storyteller's own seat
// menu, pickers and notes. It stays on this device and is never sent: the Storyteller's board
// and every other screen are left as they were.
import { Redirect, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { Script, Translate } from '../../content'
import { asCharacterId, gameText, scriptName, seatName } from '../../content'
import type { EventId, Payload, SeatId } from '../../engine'
import { isBoardEdit, reduce } from '../../engine'
import { inLocale, useStore } from '../../store'
import type { TownConnection, TownStatus } from '../../store/town'
import { connectTown, deviceKey, readHeldSeat, readTownGrimoire, writeHeldSeat, writeTownGrimoire } from '../../store/town'
import type { ViewerMessage } from '../../store/townProtocol'
import { isTownCode, normalizeTownCode, townLimits } from '../../store/townProtocol'
import { useBoardInteraction } from '../../ui/BoardInteraction'
import { Button } from '../../ui/Button'
import { EdgeButton } from '../../ui/EdgeButton'
import { formatElapsed } from '../../ui/elapsed'
import { Field } from '../../ui/Field'
import { homePath, joinPath } from '../../ui/homePath'
import { Icon } from '../../ui/icons'
import { Sheet } from '../../ui/Sheet'
import { boardBlock, hairline, palette, radius, shadows, space, tabular, type } from '../../ui/theme'
import type { SeatView } from './board'
import { boardView } from './board'
import { NoteEditor } from './NoteEditor'
import type { NoteTarget } from './NoteEditor'
import { ReminderPicker } from './ReminderPicker'
import { edits } from './seat'
import type { Reading, TownView } from './town'
import { followTown, forGame, receivedScript, receivedView, recorded, seenOf, withOwnToken } from './town'
import { TownBoard, TownMessage, townMessageText } from './TownBoard'
import { LocalGrimoireContext } from './useEdits'

export const RemoteTown = ({ code }: { readonly code?: string | undefined }) => {
  const typed = normalizeTownCode(code ?? '')
  return isTownCode(typed) ? <FollowTown key={typed} code={typed} /> : <AskCode />
}

// Opened without a code, or with one that is not a town's: the code is asked for on Home.
const AskCode = () => {
  const { settings } = useStore()
  return <Redirect href={joinPath(settings.locale)} />
}

interface Received {
  readonly view: TownView
  readonly at: number // when the Storyteller's device made it, on this device's clock
}

// The connection to one town and what it last said.
const useFollowTown = (code: string) => {
  const [status, setStatus] = useState<TownStatus>('connecting')
  const [ended, setEnded] = useState<'unknown' | 'closed'>()
  const [received, setReceived] = useState<Received>()
  const [script, setScript] = useState<Script>()
  const [own, setOwn] = useState<SeatView>()
  const [seat, setSeat] = useState<SeatId>()
  const [taken, setTaken] = useState<SeatId>()
  // The seats some screen holds, so the chooser offers the free ones.
  const [held, setHeld] = useState<readonly string[]>([])
  // Whether this screen has said what it is for yet: a seat, or only watching.
  const [decided, setDecided] = useState(() => readHeldSeat(code) !== undefined)
  // The seat this device asks for on every connection, kept so a reload or a dropped connection
  // sits the player back down. Null once the screen chose only to watch.
  const wanted = useRef(readHeldSeat(code))
  // Whether this screen sits, as far as it knows before the relay answers: a seat once taken is
  // kept until the Storyteller frees it, so the page offers no other from then on.
  const [seated, setSeated] = useState(() => typeof readHeldSeat(code) === 'string')
  const connection = useRef<TownConnection | undefined>(undefined)

  useEffect(() => {
    const key = deviceKey()
    const hello = (): ViewerMessage[] => {
      const seat = wanted.current
      return [{ t: 'watch' }, ...(seat ? [{ t: 'claim', seat, key } as const] : [])]
    }
    const link = connectTown(code, hello, message => {
      switch (message.t) {
        case 'script': {
          const read = receivedScript(message.script)
          if (read !== undefined) setScript(read)
          return
        }
        case 'town': {
          const view = receivedView(message.view)
          if (view) setReceived({ view, at: Date.now() - message.age })
          return
        }
        case 'own':
          setOwn(message.token !== null && typeof message.token === 'object' ? message.token as SeatView : undefined)
          return
        case 'seat': {
          // The relay says which seat this screen holds: the one it asked for, or none once the
          // Storyteller freed it for someone else.
          const held = message.seat as SeatId | null
          if (held === null && wanted.current) wanted.current = undefined
          if (held !== null) { wanted.current = held; setDecided(true) }
          writeHeldSeat(code, wanted.current)
          setSeat(held ?? undefined)
          setSeated(held !== null)
          if (held === null) setOwn(undefined)
          setTaken(undefined)
          return
        }
        case 'taken':
          setTaken(message.seat as SeatId)
          wanted.current = undefined
          setSeated(false)
          return
        case 'held':
          if (Array.isArray(message.seats)) setHeld(message.seats)
          return
        case 'unknown':
        case 'closed':
          writeHeldSeat(code, undefined)
          writeTownGrimoire(code, { log: [] })
          setEnded(message.t)
          return
        default:
      }
    }, setStatus)
    connection.current = link
    return () => { link.close(); connection.current = undefined }
  }, [code])

  // The name goes with the first claim alone: it is the player's to give once, as they sit.
  const claim = useCallback((to: SeatId, name?: string) => {
    wanted.current = to
    setTaken(undefined)
    connection.current?.send({ t: 'claim', seat: to, key: deviceKey(), ...(name ? { name } : {}) })
  }, [])
  const watch = useCallback(() => {
    wanted.current = null
    setDecided(true)
    writeHeldSeat(code, null)
    setTaken(undefined)
  }, [code])
  return { status, ended, received, script, own: own && own.id === seat ? own : undefined, seat, seated, taken, held, decided, claim, watch }
}

const FollowTown = ({ code }: { readonly code: string }) => {
  const store = useStore()
  const { t } = store
  const locale = store.settings.locale
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const town = useFollowTown(code)
  const { received, script, seat, own } = town
  const [choosing, setChoosing] = useState(false)

  // The script's own characters draw from it, as a script opened from a link does.
  const { showScript } = store
  useEffect(() => {
    showScript(script)
    return () => showScript(undefined)
  }, [script, showScript])

  // A screen that has not said yet whether it holds a seat is asked once the town is in, and a
  // seat granted closes the chooser.
  const [asked, setAsked] = useState(false)
  if (received && !town.decided && !asked) {
    setAsked(true)
    setChoosing(true)
  }
  const [granted, setGranted] = useState(seat)
  if (seat !== granted) {
    setGranted(seat)
    if (seat) setChoosing(false)
  }

  // The player's own grimoire of the town, kept on this device: each town that comes in is
  // written into it as the Storyteller's edits, and the player edits it as the Storyteller edits
  // theirs, with the same menu, pickers and notes.
  const [grimoire, setGrimoire] = useState(() => readTownGrimoire(code))
  useEffect(() => { if (!town.ended) writeTownGrimoire(code, grimoire) }, [code, grimoire, town.ended])
  const [followed, setFollowed] = useState<{ readonly view: TownView; readonly own: SeatView | undefined }>()
  if (script && received && (followed?.view !== received.view || followed.own !== own)) {
    setFollowed({ view: received.view, own })
    setGrimoire(kept => {
      const before = forGame(kept, received.view.game)
      const seen = seenOf(received.view, own)
      const payloads = followTown(reduce(script, before.log), before.seen, seen)
      return { ...before, log: payloads.length > 0 ? recorded(before.log, payloads) : before.log, seen }
    })
  }
  // Seats keep the names the Storyteller's device gave them, so a default one reads here as this
  // screen's own "Seat 3" whatever language the Storyteller plays in.
  const board = useMemo(() => (script ? inLocale(reduce(script, grimoire.log), locale) : undefined), [script, grimoire.log, locale])
  const append = useCallback((payload: Payload) => {
    if (isBoardEdit(payload)) setGrimoire(before => ({ ...before, log: recorded(before.log, [payload], Date.now()) }))
  }, [])
  const appendAll = useCallback((payloads: readonly Payload[]) => {
    const edits = payloads.filter(isBoardEdit)
    if (edits.length > 0) setGrimoire(before => ({ ...before, log: recorded(before.log, edits, Date.now()) }))
  }, [])
  const local = useMemo(() => (board ? { board, log: grimoire.log, append, appendAll } : undefined), [board, grimoire.log, append, appendAll])

  // As on the Storyteller's board: the reminder picker, and a note's own window.
  const [reminderTarget, setReminderTarget] = useState<SeatId>()
  const [noteTarget, setNoteTarget] = useState<NoteTarget>()
  const closeReminder = useCallback(() => setReminderTarget(undefined), [])
  const closeNote = useCallback(() => setNoteTarget(undefined), [])
  const writeNote = useCallback((at: SeatId) => { setReminderTarget(undefined); setNoteTarget({ kind: 'new', seat: at }) }, [])

  const text = useMemo(() => gameText(locale), [locale])
  // Names in this screen's language: the Storyteller's device may be set to another.
  const localized = useCallback((each: SeatView): SeatView => ({ ...each, name: seatName(locale, each.name),
    ...(each.character ? { characterName: text.role(asCharacterId(each.character)).name } : {}) }), [text, locale])
  const offered = useMemo(() => received?.view.seats.map(localized), [received, localized])
  // The town as it was told to this screen, which the plaque counts and the reference names
  // beside its rows.
  const told = useMemo(() => (received ? withOwnToken(received.view.seats.map(localized), own ? localized(own) : undefined) : undefined),
    [received, own, localized])
  const view = useMemo(() => (received && told ? { ...received.view, seats: told, ...(script ? { name: scriptName(script, locale) } : {}) } : undefined),
    [received, told, script, locale])
  const reference = useMemo(() => (script && told ? { script, seats: told } : undefined), [script, told])
  const lit = useMemo(() => (seat ? [seat] : []), [seat])
  // The player's grimoire as the board draws it. A seat they have given no character shows its
  // back, as the town does, and the day's nominations are the town's. Keep the expensive view
  // calculation independent of the reminder picker's highlighted seat.
  const ringBase = useMemo(() => {
    if (!board || !received) return undefined
    const shown = new Map(received.view.seats.map(each => [each.id, each]))
    const seats = boardView(board, grimoire.log, locale).seats.map((each): SeatView => {
      const now = shown.get(each.id)
      return { ...each, ...(each.character === '' ? { faceDown: true } : {}), ...(now?.onBlock ? { onBlock: true } : {}),
        ...(now?.nominee ? { nominee: true } : {}), ...(now?.nominator ? { nominator: true } : {}) }
    })
    return {
      seats,
      onAddReminder: setReminderTarget,
      onRemoveReminder: (placedBy: EventId) => append(edits.removeToken(placedBy)),
      onMoveReminder: (placedBy: EventId, to: SeatId) => appendAll(edits.moveToken(board, placedBy, to)),
      onEditNote: (placedBy: EventId) => setNoteTarget({ kind: 'placed', placedBy }),
    }
  }, [board, received, grimoire.log, locale, append, appendAll])
  const ring = useMemo(() => (ringBase ? { ...ringBase, ...(reminderTarget ? { ringed: reminderTarget } : {}) } : undefined), [ringBase, reminderTarget])

  const another = () => router.replace(joinPath(locale))
  if (town.ended) return <TownMessage>
    <Text style={townMessageText}>{t(town.ended === 'unknown' ? 'town.unknown' : 'town.closed')}</Text>
    <Button label={t('town.otherCode')} onPress={another} />
    <Button label={t('common.home')} icon="home" onPress={() => router.replace(homePath(locale))} variant="text" />
  </TownMessage>
  if (!received || !view) return <TownMessage>
    <Text style={townMessageText}>{t(town.status === 'offline' ? 'town.offline' : 'town.connecting')}</Text>
  </TownMessage>

  const clock = readingClock(received.view.played, received.at)
  const timer = received.view.timer ? <TownTimer reading={received.view.timer} at={received.at} t={t} /> : undefined
  // The Storyteller's corner: the eye, the way home, and a seat to take while this screen only
  // watches. A screen that sits has the ring round its seat and nothing to choose again.
  const toolbar = <View style={styles.toolbar}>
    {local ? <ShowButton label={t('board.show')} /> : null}
    {town.seated ? null : <EdgeButton icon="player" label={t('town.chooseSeat')} onPress={() => setChoosing(true)} expanded={choosing} />}
    <EdgeButton icon="home" label={t('common.home')} onPress={() => router.replace(homePath(locale))} />
  </View>
  return <LocalGrimoireContext.Provider value={local}>
    <View style={styles.root}>
      <TownBoard view={view} t={t} lit={lit} grimoire={ring} clock={clock} toolbar={toolbar} reference={reference} {...(timer ? { timer } : {})}
        tourReady={!!local && town.seated && town.status === 'open' && !choosing && reminderTarget === undefined && noteTarget === undefined} />
      {town.status !== 'open' ? <View pointerEvents="none" style={[styles.banner, { top: insets.top + space.sm }]}>
        <Text role="status" aria-live="polite" style={[type.text.small, { color: palette.text }]}>{t(town.status === 'offline' ? 'town.offline' : 'town.connecting')}</Text>
      </View> : null}
      <SeatChooser visible={choosing && !town.seated} seats={offered ?? []} held={town.held} taken={town.taken} t={t}
        onClaim={town.claim} onWatch={() => { town.watch(); setChoosing(false) }} onClose={() => setChoosing(false)} />
      {local ? <>
        <ReminderPicker target={reminderTarget} onClose={closeReminder} onWriteNote={writeNote} />
        <NoteEditor target={noteTarget} onClose={closeNote} />
      </> : null}
    </View>
  </LocalGrimoireContext.Provider>
}

// The Storyteller's eye, which brings up the blank card for this screen to show: a token or a few
// words turned to the Storyteller at night, or to another player in private. It is drawn in the
// town's corner, inside the board that holds the card. Showing sends nothing.
const ShowButton = ({ label }: { readonly label: string }) => {
  const { showCard } = useBoardInteraction()
  return <div data-tour="show"><EdgeButton icon="show" label={label} onPress={() => showCard({ words: '', characters: [] })} /></div>
}

// A clock in a view is a reading at the moment it was made: one still running starts from then.
const readingClock = (played: Reading, at: number) => (played.running ? { startedAt: at - played.ms } : { elapsedMs: played.ms })

// The day's discussion timer as the Storyteller's plaque shows it, counting down here from the
// reading the view carried.
const TownTimer = ({ reading, at, t }: { readonly reading: Reading; readonly at: number; readonly t: Translate }) => {
  const deadline = reading.running ? at + reading.ms : undefined
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (deadline === undefined) return
    let wake: ReturnType<typeof setTimeout> | undefined
    const tick = () => {
      const time = Date.now()
      setNow(time)
      const left = deadline - time
      if (left > 0) wake = setTimeout(tick, left % 1000 || 1000)
    }
    tick()
    return () => clearTimeout(wake)
  }, [deadline])
  const remaining = deadline !== undefined ? Math.max(0, deadline - now) : reading.ms
  const time = formatElapsed(Math.ceil(remaining / 1000) * 1000)
  return <View style={styles.timer}>
    <View style={styles.timerReading}>
      <Icon name={deadline === undefined && remaining > 0 ? 'pause' : 'timer'} size={14} color={palette.text} />
      <Text accessibilityRole="timer" accessibilityLabel={t('day.timerSummary', { time })} style={[type.text.small, tabular, styles.countdown]}>{time}</Text>
    </View>
    {remaining === 0 ? <Text style={[type.text.small, styles.finished]}>{t('day.timerFinished')}</Text> : null}
  </View>
}

// Where this screen's player sits, which shows them their own token, or only watching. A seat is
// taken once: the name is asked again before the token shows, since from then on only the
// Storyteller can free the seat.
const SeatChooser = ({ visible, seats, held, taken, t, onClaim, onWatch, onClose }: {
  readonly visible: boolean
  readonly seats: readonly SeatView[]
  readonly held: readonly string[]
  readonly taken: SeatId | undefined
  readonly t: Translate
  readonly onClaim: (seat: SeatId, name?: string) => void
  readonly onWatch: () => void
  readonly onClose: () => void
}) => {
  const [picked, setPicked] = useState<SeatId>()
  // The seat's name as the player would have it, sent only where they changed it.
  const [name, setName] = useState('')
  const pick = (seat: SeatView) => { setPicked(seat.id); setName(seat.name) }
  const back = () => setPicked(undefined)
  // Every opening starts on the seats.
  const [shown, setShown] = useState(visible)
  if (shown !== visible) {
    setShown(visible)
    if (visible) back()
  }
  const asked = seats.find(each => each.id === picked)
  // Another screen took it meanwhile: back to the seats that are left.
  if (picked !== undefined && (taken === picked || !asked)) back()
  const takenName = seats.find(each => each.id === taken)?.name
  if (asked) return <Sheet visible={visible} title={t('town.confirmSeat', { name: asked.name })} onClose={onClose} closeLabel={t('common.close')}
    onBack={back} backLabel={t('common.back')}>
    <Field label={t('town.yourName')} value={name} onChange={setName} maxLength={townLimits.name} />
    <Text style={[type.text.body, { color: palette.ink }]}>{t('town.seatKept')}</Text>
    <Button label={t('town.seeToken')} icon="show" variant="primary" surface="paper"
      onPress={() => onClaim(asked.id, name.trim() && name.trim() !== asked.name ? name.trim() : undefined)} />
  </Sheet>
  return <Sheet visible={visible} title={t('town.chooseSeat')} onClose={onClose} closeLabel={t('common.close')}>
    {takenName ? <Text role="alert" style={[type.text.small, { color: palette.danger }]}>{t('town.seatTaken', { name: takenName })}</Text> : null}
    <View style={styles.seats}>
      {seats.map(each => <Button key={each.id} label={each.name} onPress={() => pick(each)} surface="paper" disabled={held.includes(each.id)} />)}
    </View>
    <Button label={t('town.justWatch')} icon="screen" onPress={onWatch} variant="text" surface="paper" />
  </Sheet>
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  banner: { position: 'absolute', alignSelf: 'center', zIndex: 3, paddingHorizontal: space.md, paddingVertical: space.xs,
    borderRadius: radius.control, backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted },
  // The Storyteller's toolbar frame.
  toolbar: { flexDirection: 'row', alignItems: 'center', padding: space.xxs, borderRadius: radius.control,
    backgroundColor: palette.ink, borderWidth: hairline, borderColor: palette.inkMuted, boxShadow: shadows.lifted },
  timer: { borderTopWidth: 1, borderTopColor: boardBlock.borderColor, paddingTop: space.xs, marginTop: space.xs },
  timerReading: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  countdown: { color: palette.text, fontSize: 12 },
  finished: { color: palette.parchment, fontSize: 12 },
  seats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
})
