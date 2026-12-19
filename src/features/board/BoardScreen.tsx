// References reserve board width only when there is room for both. On smaller screens
// the paper overlays the board, without shrinking the seating circle to an unusable strip.
import type { ComponentType, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { emptySeat, scriptName } from '../../content'
import type { EventId, SeatId } from '../../engine'
import type { Chapter } from '../../store/chronicle'
import { BoardInteractionProvider, useBoardInteraction } from '../../ui/BoardInteraction'
import { referenceTabWidth } from './boardLayout'
import { Button } from '../../ui/Button'
import { EdgeButton } from '../../ui/EdgeButton'
import { BoardCard } from './BoardCard'
import { Confirm } from '../../ui/Confirm'
import { Empty } from '../../ui/Empty'
import type { BoardPanels } from '../../ui/Panel'
import { PanelActionsContext, PanelVisibilityContext } from '../../ui/Panel'
import { PageEnter, Screen } from '../../ui/Screen'
import { usePhone } from '../../ui/breakpoint'
import { hairline, layout, palette, radius, seatMetrics, shadows, space, tokenSize, type, voteDock } from '../../ui/theme'
import type { Size } from '../../ui/theme'
import { Token } from '../../ui/Token'
import { BoardBackground } from '../../ui/BoardBackground'
import { useLayoutViewport } from '../../ui/Viewport'
import { useWakeLock } from '../../ui/wakeLock'
import { looseChoices } from './board'
import { BluffPicker, BoardBluffs } from './BoardBluffs'
import { evilLearnsTeam } from './nightReference'
import { BoardToolbar } from './BoardToolbar'
import { LooseCharacters } from './LooseCharacters'
import { PhasePlaque } from './PhasePlaque'
import { NoteEditor } from './NoteEditor'
import type { NoteTarget } from './NoteEditor'
import { ReminderPicker } from './ReminderPicker'
import { ReplayBar, replayBarHeight } from './ReplayBar'
import { ReplayCaption } from './ReplayCaption'
import { ReferenceDrawer } from './ReferenceRail'
import { useBoardPanels } from './useBoardPanels'
import { boardGeometry, centrePanelWidth, tokenStripHeight, toolbarHeight } from './boardGeometry'
import { ArrangeControls, hintRoom } from './ArrangeControls'
import { centreSpot, isFree, layoutPositions, toPlace } from './freeLayout'
import type { Point } from './freeLayout'
import { centreBoxes } from './ringLayout'
import type { RingGeometry } from './ringLayout'
import { edits } from './seat'
import { SeatRing } from './SeatRing'
import { TokenStrip } from './TokenStrip'
import { useBoard } from './useBoard'
import { useEdits } from './useEdits'
import { EndGame } from './EndGame'
import { VictoryAnnouncement } from './VictoryAnnouncement'
import { watchSpectators } from '../../store/spectators'
import type { GameId } from '../../store'
import { isApp } from '../../store/server'
import { useStore } from '../../store'
import { ShareTown, useTownShare } from './ShareTown'
import { GameOverActions, actionsRoom, revealHintRoom } from './GameOverActions'
import { fitsUnder } from './victory'
import { Tour } from '../../ui/Tour'
import { useBackCloses } from '../../ui/back'
import { useTour } from '../../ui/useTour'
import { arrangeTour, boardTour, drawerTour } from '../../ui/tourSteps'

export interface BoardHistoryProps {
  readonly visible: boolean
  readonly chapters: readonly Chapter[]
  readonly onClose: () => void
}

export interface BoardScreenProps {
  readonly id: string // the game id the route was given
  readonly replay?: boolean | 'history'
  readonly openSetup?: boolean // the board opens with its setup window up, as after discovery
  readonly deal?: boolean // the game was dealt just before it opened, so the ring deals it
  readonly panels: BoardPanels // each phase's node renders its own Panel into the slot
  readonly timer?: ReactNode
  readonly History: ComponentType<BoardHistoryProps> // the window History in More opens
}

// A ring holds at most twenty seats, so arranging a full one offers no add-seat markers.
const maxSeats = 20
// The result never runs wider than this, however much room the ring leaves.
const resultWidth = 560
// A narrow vote stacks the tally under a heading that may take two lines.
const stackedVoteHeight = 200
const noSeats: readonly SeatId[] = []
const noDeaths: readonly { readonly name: string; readonly character: string }[] = []

// A landscape board this tall has room for the bluff tray's title; a phone on its side does not.
const tallBoard = 600
// Docked actions take the foot from the bluffs and the plaque, which stay measured where they
// were, so the ring does not move as the game ends.
const aside = { 'aria-hidden': true, pointerEvents: 'none' } as const
// A control measured again at the same size keeps the board's layout as it was.
const sameSize = (next: Size) => (previous: Size) => previous.width === next.width && previous.height === next.height ? previous : next

export const BoardScreen = (props: BoardScreenProps) => (
  <BoardInteractionProvider>
    <Board {...props} />
  </BoardInteractionProvider>
)

const Board = ({ id, replay = false, openSetup = false, deal = false, panels, timer, History }: BoardScreenProps) => {
  const [historyOpen, setHistoryOpen] = useState(false)
  const b = useBoard(id, replay, historyOpen)
  const store = useStore()
  // The town shared with other screens follows the game for as long as the board is open.
  const share = useTownShare(id as GameId)
  const shared = share.town !== undefined
  const [shareOpen, setShareOpen] = useState(false)
  // Asking for the window is asking to share: the code is there as it opens.
  const startShare = share.start
  const openShare = useCallback(() => {
    startShare()
    setShareOpen(true)
  }, [startShare])
  const e = useEdits()
  const interaction = useBoardInteraction()
  const insets = useSafeAreaInsets()
  const window = useLayoutViewport()
  const phone = usePhone()
  const p = palette
  const t = b.t
  const [bluffsOpen, setBluffsOpen] = useState(false)
  // Opened from the not-in-play phrase, the drawer is on the way to a card, so its Show leads.
  const [bluffsToShow, setBluffsToShow] = useState(false)
  const openBluffs = useCallback((toShow: boolean) => { setBluffsToShow(toShow); setBluffsOpen(true) }, [])
  const openBluffsFromTray = useCallback(() => openBluffs(false), [openBluffs])
  const closeBluffs = useCallback(() => setBluffsOpen(false), [])
  const [looseOpen, setLooseOpen] = useState(false)
  const closeLoose = useCallback(() => setLooseOpen(false), [])
  const closeHistory = useCallback(() => setHistoryOpen(false), [])
  const { phaseOpen, setPhaseOpen, closePhase, referenceTab, setReferenceTab, openReference, closeReference,
    locator, referenceSeats, changeReference, arranging, toggleArrange, stopArranging, chosenSeat, setChosenSeat, trading, trade } =
    useBoardPanels(b, interaction, openSetup)
  const [toolbarSize, setToolbarSize] = useState({ width: 260, height: 50 })
  const [exitSize, setExitSize] = useState({ width: 120, height: 44 })
  // A first guess at the tray, its title included where it shows, so the first fit is the last.
  const [bluffsSize, setBluffsSize] = useState({ width: 190, height: window.width > window.height && window.height < tallBoard ? 62 : 76 })
  const [clockHeight, setClockHeight] = useState(68)
  const tableView = useRef<ViewInstance>(null)
  // The drawer keeps its sliding width to itself and reports only what it takes from the board,
  // which changes on screens wide enough to yield space; on a narrower one the board never redraws.
  const [reservedWidth, setReservedWidth] = useState(referenceTabWidth)
  const [confirmHome, setConfirmHome] = useState(false)
  const [endOpen, setEndOpen] = useState(false)
  const [reminderTarget, setReminderTarget] = useState<SeatId | undefined>(undefined)
  const closeReminder = useCallback(() => setReminderTarget(undefined), [])
  const [noteTarget, setNoteTarget] = useState<NoteTarget | undefined>(undefined)
  const closeNote = useCallback(() => setNoteTarget(undefined), [])
  const closeShare = useCallback(() => setShareOpen(false), [])
  const closeEnd = useCallback(() => setEndOpen(false), [])
  const cancelHome = useCallback(() => setConfirmHome(false), [])
  const openBluffsToShow = useCallback(() => openBluffs(true), [openBluffs])
  const writeNoteFromReminder = useCallback((seat: SeatId) => { setReminderTarget(undefined); setNoteTarget({ kind: 'new', seat }) }, [])
  const choosingSeats = !!interaction.pick || !!interaction.seatAction
  const { pick, cancelRequest } = interaction
  const hasCenterPanel = !!interaction.centerPanel
  const phase = b.board?.clock.phase
  const { undo } = b

  const availableWidth = window.width - insets.left - insets.right
  const replayHeight = b.lookingBack ? replayBarHeight(availableWidth) : 0
  const availableHeight = Math.max(0, window.height - insets.top - insets.bottom - replayHeight)
  const landscape = window.width > window.height
  const live = !b.lookingBack
  const seatCount = b.view?.seats.length ?? 0
  const stripCount = b.view ? b.view.loose.length + b.view.grants.length : 0
  const measures = useMemo(() => ({ width: availableWidth, height: availableHeight, landscape, live,
    reserved: live ? reservedWidth : 0, toolbar: live ? toolbarSize : exitSize, bluffs: bluffsSize, clockHeight, seats: seatCount, strip: stripCount }),
  [availableWidth, availableHeight, landscape, live, reservedWidth, toolbarSize, exitSize, bluffsSize, clockHeight, seatCount, stripCount])
  const opened = useMemo(() => boardGeometry(measures), [measures])
  // Where the seats are drawn: laid out as the room, or on the circle. Keep the same array
  // reference across edits that do not move any seat so ring layout memos stay warm.
  const placesKey = b.view?.seats.map(seat => (seat.place ? `${seat.place.x},${seat.place.y}` : '')).join(';') ?? ''
  const seatsForPlaces = b.view?.seats
  const places = useMemo(() => seatsForPlaces?.map(seat => seat.place) ?? [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placesKey])
  const free = isFree(places)
  const placed = useCallback((at: RingGeometry) => free ? { ...at, positions: layoutPositions(at, places, seatMetrics) } : at, [free, places])
  // A finished game's actions go under the result where the middle holds them both. On a phone,
  // in thumb reach, or where the middle is too small, they dock at the foot, and a board on its
  // side then gives its foot up to them as a portrait one always does.
  const over = b.board?.clock.phase === 'over' && !b.lookingBack
  const winner = b.board?.clock.phase === 'over' ? b.board.result?.winner : undefined
  // A finished game offers the reveal only while a spectator window is open on it, so a board
  // nobody is watching stays as any finished game.
  const [watched, setWatched] = useState(false)
  useEffect(() => {
    if (!over) return
    const stop = watchSpectators(id, setWatched)
    return () => { stop(); setWatched(false) }
  }, [id, over])
  // Screens following a shared town are watching too.
  const revealing = over && (watched || shared)
  const resultRoom = useMemo(() => revealing ? { width: actionsRoom.width, height: actionsRoom.height + revealHintRoom } : actionsRoom, [revealing])
  const actionsCentred = useMemo(() => over && !!winner && !phone
    && fitsUnder(centreBoxes(placed(opened.ring), seatMetrics, resultWidth), resultRoom), [over, winner, phone, placed, opened, resultRoom])
  const actionsDocked = over && !actionsCentred
  // Measure before reserving the foot. A phone on its side can have room across the ring but
  // too little between the top seat's name and the bottom tokens. An upright phone always docks.
  const panelAt = useMemo(() => {
    if (!hasCenterPanel || (phone && !landscape) || !opened.fitted) return undefined
    const ring = placed(opened.ring)
    const width = centrePanelWidth(ring.band.width, ring.size)
    const height = width >= voteDock.rowFrom ? layout.statusBand : stackedVoteHeight
    return centreSpot(centreBoxes(ring, seatMetrics, width), width, height)
  }, [hasCenterPanel, phone, landscape, opened, placed])
  const panelDocked = hasCenterPanel && !panelAt
  const footOccupied = actionsDocked || panelDocked
  const footDocked = footOccupied && landscape
  const geometry = useMemo(() => footDocked ? boardGeometry({ ...measures, foot: true }) : opened, [footDocked, measures, opened])
  const ring = useMemo(() => placed(geometry.ring), [placed, geometry.ring])
  const resultBoxes = useMemo(() => centreBoxes(ring, seatMetrics, resultWidth), [ring])
  // The arrangement's controls make way for a laid-out room: in its middle where that is clear,
  // else docked at the foot over the bluffs and the plaque, which arranging does not need.
  const [turnSize, setTurnSize] = useState<Size>()
  const turnAt = useMemo(() => free && turnSize
    ? centreSpot(centreBoxes(ring, seatMetrics, ring.band.width), turnSize.width, turnSize.height + 2 * hintRoom) : undefined,
  [free, turnSize, ring])
  const turnDocked = free && turnSize !== undefined && turnAt === undefined
  const seatsRight = free ? Math.max(-Infinity, ...ring.positions.map(at => at.x + ring.size / 2)) : geometry.seatsRight
  const boardScript = b.board?.script
  const hasLooseChoices = useMemo(() => (boardScript ? looseChoices(boardScript).length > 0 : false), [boardScript])
  const panelActions = useMemo(() => ({ shareTown: openShare, sharing: shared, chooseBluffs: openBluffsFromTray }), [openShare, shared, openBluffsFromTray])
  const panelVisibility = useMemo(
    () => ({ open: !pick && !hasCenterPanel && (phaseOpen || choosingSeats), onClose: closePhase, closeLabel: t('common.close') }),
    [pick, hasCenterPanel, phaseOpen, choosingSeats, closePhase, t],
  )
  const { append, appendAll, board: edited } = e
  const addReminder = useCallback((seat: SeatId) => setReminderTarget(seat), [])
  const removeReminder = useCallback((placedBy: EventId) => append(edits.removeToken(placedBy)), [append])
  const moveReminder = useCallback((placedBy: EventId, to: SeatId) => {
    const move = edited ? edits.moveToken(edited, placedBy, to) : []
    if (move.length > 0) appendAll(move)
  }, [edited, appendAll])
  const editNote = useCallback((placedBy: EventId) => setNoteTarget({ kind: 'placed', placedBy }), [])
  // The toolbar keeps the same handlers from render to render, so an edit leaves it alone.
  // The eye opens the blank card: its phrases are the cards about no seat, and anything else is
  // written or typed in tokens on it.
  const { showCard } = interaction
  const openShow = useCallback(() => showCard({ words: '', characters: [] }), [showCard])
  const openLoose = useCallback(() => setLooseOpen(true), [])
  const openHistory = useCallback(() => setHistoryOpen(true), [])
  const openEnd = useCallback(() => setEndOpen(true), [])
  const askHome = useCallback(() => setConfirmHome(true), [])
  // The spectator view opens in a window of its own, which the Storyteller drags to the screen
  // the table watches. The window keeps one name, so asking again, in this game or the next,
  // loads the game into the window already on that screen.
  const openSpectators = useCallback(() => { globalThis.open?.(`/game/${encodeURIComponent(id)}?view=spectator`, 'botc-spectator') }, [id])
  // A second window needs a desktop to drag it on. A device with only a touch screen shows one
  // page at a time, and mirroring it would put the grimoire on the table's screen.
  // The Android app has no windows: the second one would replace the board.
  const [secondWindow] = useState(() => !isApp() && globalThis.matchMedia?.('(any-pointer: fine)').matches === true)
  const { reveal } = b
  const revealSeat = useCallback((seat: SeatId) => reveal([seat]), [reveal])
  const revealRest = useCallback(() => reveal('all'), [reveal])
  const revealBluffs = useCallback(() => reveal('bluffs'), [reveal])
  const updateTurnSize = useCallback((size: Size) =>
    setTurnSize(previous => previous && previous.width === size.width && previous.height === size.height ? previous : size), [])

  const currentBoard = b.board
  const currentView = b.view
  const aliveCount = useMemo(() => currentBoard ? currentBoard.seats.filter(seat => seat.alive).length : 0, [currentBoard])
  const unrevealed = useMemo(
    () => (live && over && currentView ? currentView.seats.filter(seat => !b.revealed.includes(seat.id)).map(seat => seat.id) : noSeats),
    [live, over, currentView, b.revealed],
  )
  const phaseAction = live && !over
  const currentPhase = currentBoard?.clock.phase
  const currentNight = currentBoard?.clock.night ?? 0
  const clockProps = useMemo(() => ({
    width: geometry.clockWidth,
    // A result on the velvet says the game is over; an older ending without one needs saying here.
    phase: over && !winner ? b.phaseLabel
      : b.statusPhase === 'setup' ? t('board.setup') : t(b.statusPhase === 'day' ? 'board.day' : 'board.night', { n: currentNight }),
    timer: !b.lookingBack && currentPhase === 'day' ? timer : null,
    phaseIcon: (b.statusPhase === 'setup' ? 'setup' : b.statusPhase === 'day' ? 'sun' : 'order') as 'setup' | 'sun' | 'order',
    aliveLabel: t('board.aliveCount', { alive: aliveCount, total: seatCount }),
    ...(b.elapsedStartedAt !== undefined ? { startedAt: b.elapsedStartedAt } : { elapsedMs: b.elapsedMs ?? 0 }),
  }), [geometry.clockWidth, over, winner, b.phaseLabel, b.statusPhase, currentNight, b.lookingBack, currentPhase, timer, aliveCount, seatCount, b.elapsedStartedAt, b.elapsedMs, t])
  const diedTonight = useMemo(() => {
    if (!currentView || currentView.diedTonight.length === 0) return noDeaths
    return currentView.diedTonight.flatMap(seatId => currentView.seats.filter(seat => seat.id === seatId)
      .map(seat => ({ name: seat.name, character: seat.characterName })))
  }, [currentView])
  const handlePhase = useCallback(() => {
    if (pick) cancelRequest()
    setPhaseOpen(!phaseOpen)
    setReferenceTab(null)
  }, [pick, cancelRequest, phaseOpen, setPhaseOpen, setReferenceTab])
  const handleStartDay = useCallback(() => {
    cancelRequest()
    append({ kind: 'phase', to: 'day' })
    setReferenceTab(null)
    setPhaseOpen(false)
  }, [cancelRequest, append, setReferenceTab, setPhaseOpen])

  // In a laid-out room a seat added or moved into a gap sits between its new neighbours, unless
  // both are on the circle, where it takes its place on the circle too.
  const betweenPlaced = useCallback((gap: number) =>
    currentBoard ? [currentBoard.seats[gap - 1], currentBoard.seats[gap % seatCount]].some(seat => seat?.place) : false,
  [currentBoard, seatCount])
  const addSeat = useCallback((at: number, spot: Point) => {
    if (!currentBoard || seatCount >= maxSeats) return
    let nextNumber = seatCount + 1
    while (currentBoard.seats.some(seat => seat.name === t('setup.defaultSeat', { n: nextNumber }))) nextNumber++
    const add = edits.addSeat(t('setup.defaultSeat', { n: nextNumber }), at, emptySeat, 'good')
    appendAll(add.kind === 'addSeat' && betweenPlaced(at) ? [add, edits.placeSeat(add.seat, toPlace(spot, ring.band))] : [add])
  }, [currentBoard, seatCount, t, appendAll, betweenPlaced, ring.band])
  const turnSeats = useCallback((direction: 'clockwise' | 'counterclockwise') => {
    if (!currentBoard || !live) return
    const edit = edits.turnSeats(currentBoard.seats.map(seat => seat.id), direction)
    if (edit) appendAll(edits.keepSpots(currentBoard, [edit]))
  }, [currentBoard, live, appendAll])
  // Onto another seat the two swap; into a gap the seat takes that place.
  const moveSeat = useCallback((seat: SeatId, to: SeatId | number, spot?: Point) => {
    if (!currentBoard || !live) return
    const ids = currentBoard.seats.map(s => s.id)
    if (typeof to !== 'number') {
      const swap = edits.swapSeats(ids, seat, to)
      if (swap.length > 0) appendAll(edits.keepSpots(currentBoard, swap))
      return
    }
    const insert = edits.insertSeat(ids, seat, to)
    if (!insert) return
    const placedSeat = betweenPlaced(to) && spot ? [edits.placeSeat(seat, toPlace(spot, ring.band))]
      : currentBoard.seats.find(s => s.id === seat)?.place ? [edits.placeSeat(seat)] : []
    appendAll([insert, ...placedSeat])
  }, [currentBoard, live, appendAll, betweenPlaced, ring.band])
  const placeSeat = useCallback((seat: SeatId, at: Point) => {
    if (live) append(edits.placeSeat(seat, toPlace(at, ring.band)))
  }, [live, append, ring.band])
  const backToCircle = useCallback(() => {
    if (!currentBoard || !live) return
    const back = edits.backToCircle(currentBoard)
    if (back.length > 0) appendAll(back)
  }, [currentBoard, live, appendAll])
  const arrangeProp = useMemo(
    () => (arranging ? { onTurn: seatCount > 1 ? turnSeats : undefined, onBackToCircle: free ? backToCircle : undefined, onDone: stopArranging } : undefined),
    [arranging, seatCount, turnSeats, free, backToCircle, stopArranging],
  )

  // The tour waits for a quiet board: a live game by day or before the first night, with every
  // window, vote and drawer closed, and tokens on the seats. Arranging has its own step.
  const dealt = b.view?.seats.some(seat => seat.character !== '') ?? false
  const boardClear = live && !over && b.focused && !arranging && !phaseOpen
    && referenceTab === null && !interaction.card && !hasCenterPanel && !choosingSeats && reminderTarget === undefined
    && noteTarget === undefined && !bluffsOpen && !looseOpen && !historyOpen && !shareOpen && !endOpen && !confirmHome
  const boardQuiet = boardClear && dealt && (phase === 'setup' || phase === 'day')
  const arrangeQuiet = arranging && live && !hasCenterPanel && chosenSeat === undefined && seatCount > 1
  // A sheet of the reference out for the first time, at any phase, says it pulls wider.
  const drawerQuiet = live && !over && b.focused && referenceTab !== null && !arranging && !interaction.card && !hasCenterPanel && !choosingSeats
  const tour = useTour({ store, ...(arranging ? { quiet: arrangeQuiet, tour: arrangeTour }
    : referenceTab !== null ? { quiet: drawerQuiet, tour: drawerTour } : { quiet: boardQuiet, tour: boardTour }) })

  // A locked phone mid-night is worse than a bright one. Hold the lock only while a live game is
  // on screen and active, and release it once the game ends, enters replay or loses focus.
  useWakeLock(b.focused && !b.missing && !!b.board && !b.lookingBack && b.board.clock.phase !== 'over')
  // Back ends what Escape ends on the board itself: a pick, the arrangement, a vote, the reference.
  // Windows, drawers, the card and a seat's menu hold Back on their own.
  useBackCloses(live && (!!pick || arranging || hasCenterPanel || referenceTab !== null))

  if (b.missing) {
    return (
      <Screen surface="paper" title={t('common.appName')} onBack={b.goHome} backLabel={t('common.back')}>
        <Empty message={t('board.missing')} actionLabel={t('common.home')} onAction={b.goHome} />
      </Screen>
    )
  }
  const board = b.board
  const view = b.view
  if (!board || !view) {
    return (
      <Screen title={t('common.appName')} >
        <Text style={[type.text.body, { color: p.muted }]}>{t('common.loading')}</Text>
      </Screen>
    )
  }

  const { columnWidth, statusHeight, utilitiesHeight, utilitiesWidth, clockWidth, topBandHeight } = geometry
  const hasUtilities = stripCount > 0
  const dockWidth = Math.min(440, availableWidth - 2 * space.sm)

  const grantLabel = (from: string | undefined) => from ?? t('board.storyteller')
  const grantA11y = (characterId: string, from: string | undefined) =>
    from === undefined
      ? t('board.grantOwn', { character: e.name(characterId) })
      : t('board.grantFrom', { character: e.name(characterId), name: from })

  // The bluffs the Storyteller saved go up the same way, from the tray.
  const bluffsHidden = live && over && view.bluffs.length > 0 && !b.bluffsRevealed
  const revealHint = revealing ? unrevealed.length > 0 || bluffsHidden ? t('board.revealHint') : '' : undefined
  const canLocate = phaseAction && !choosingSeats && !arranging && !hasCenterPanel
  const toolbar = <BoardToolbar t={t}
    arranging={arranging} onArrange={toggleArrange}
    {...(arrangeProp ? { arrange: arrangeProp } : {})}
    arrangeDisabled={seatCount >= maxSeats && (seatCount < 2 || hasCenterPanel)}
    onShow={openShow}
    onLoose={openLoose} looseDisabled={!hasLooseChoices}
    onHistory={openHistory} historyDisabled={!b.hasHistory} onEnd={openEnd} onHome={askHome}
    onShareTown={live ? openShare : undefined} sharing={shared}
    over={over} onReveal={revealRest} revealed={unrevealed.length === 0 && !bluffsHidden}
    />
  // A finished game leaves nothing to resume, so its Home leaves without asking.
  const actions = <GameOverActions t={t} hint={revealHint} onPlayAgain={b.playAgain} onReplay={b.enterReplay} onHome={b.goHome} />

  const table = (
    <View
      style={[
        styles.column,
        {
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: b.lookingBack ? 0 : insets.bottom,
        },
      ]}
    >
      <View style={{ width: columnWidth, height: availableHeight }}>
        <View style={{ height: topBandHeight }} />
        {hasUtilities ? <View pointerEvents="box-none" style={[styles.utilitiesOverlay, { width: utilitiesWidth, top: toolbarHeight }]}>
          <TokenStrip previousLabel={t('board.previousTokens')} nextLabel={t('board.nextTokens')}>
            {view.loose.map((c, i) => (
              <Token
                key={`${c}-${i}`}
                size={52}
                character={c}
                printName name={e.name(c)}
                accessibilityLabel={t('board.inPlay', { name: e.name(c) })}
                {...(live ? { onPress: openLoose } : {})}
              />
            ))}
            {view.grants.map((g) => (
              <View key={g.key} style={styles.grant} accessibilityLabel={grantA11y(g.character, g.from)}>
                <Token size={tokenSize.corner} character={g.character} printName name={e.name(g.character)} />
                <Text style={[type.text.label, styles.grantName, { color: p.text }]} numberOfLines={1}>
                  {grantLabel(g.from)}
                </Text>
              </View>
            ))}
          </TokenStrip>
        </View> : null}

        <View style={{ paddingTop: geometry.fitted ? 0 : utilitiesHeight }}>
          <View style={styles.ring}>
            {b.replay && geometry.fitted && !winner ? (
              <ReplayCaption ring={ring} seats={view.seats} step={b.replay.steps[b.replay.at]!} phase={board.clock.phase} label={b.phaseLabel} t={t} />
            ) : null}
            <SeatRing seats={view.seats} band={geometry.band} geometry={ring} free={free} obstacles={geometry.obstacles} t={t} readOnly={b.lookingBack}
              lit={b.replay ? b.replay.steps[b.replay.at]!.seats : canLocate ? referenceSeats : noSeats}
              {...(turnAt ? { turnAt } : {})} turnDocked={turnDocked} onTurnSize={updateTurnSize}
              {...(panelAt ? { panelAt } : {})} deal={deal} showCards={live && !over}
              {...(live && revealing ? { unrevealed, onReveal: revealSeat } : {})}
              {...(live ? { onAddReminder: addReminder, onRemoveReminder: removeReminder, onEditNote: editNote } : {})}
              {...(reminderTarget !== undefined ? { ringed: reminderTarget } : {})}
              {...(live && !arranging ? { onMoveReminder: moveReminder } : {})} {...(arranging && live && seatCount < maxSeats ? { onGap: addSeat } : {})}
              {...(arranging && live && !hasCenterPanel ? { onArrangeDone: stopArranging,
                ...(seatCount > 1 ? { onMoveSeat: moveSeat, onPlaceSeat: placeSeat,
                onChooseSeat: setChosenSeat, onTrade: trade, trading, ...(chosenSeat !== undefined ? { chosenSeat } : {}) } : {}) } : {})} />
          </View>
          {winner ? <VictoryAnnouncement winner={winner} label={t(winner === 'good' ? 'board.goodWins' : 'board.evilWins')}
            boxes={resultBoxes} band={ring.band} left={(columnWidth - geometry.band.width) / 2}
            {...(actionsCentred ? { actions: { node: actions, room: resultRoom } } : {})}
            top={geometry.fitted ? 0 : utilitiesHeight} /> : null}
        </View>

        <View pointerEvents="box-none" style={[styles.statusBand, { height: statusHeight, width: columnWidth }]}>
          <View onLayout={event => {
            const { width, height } = event.nativeEvent.layout
            setBluffsSize(sameSize({ width, height }))
          }} {...(footOccupied ? aside : {})} style={footOccupied ? styles.aside : null}>
            {/* A small game deals no bluffs, but ones already saved stay where they can be seen. */}
            {evilLearnsTeam(board) || view.bluffs.length > 0
              ? <BoardBluffs bluffs={view.bluffs} boardWidth={availableWidth} clockWidth={clockWidth} canEdit={live} titled={!landscape || availableHeight >= tallBoard} onOpen={openBluffsFromTray}
                onReveal={revealing && bluffsHidden ? revealBluffs : undefined} />
              : null}
          </View>
        </View>


      </View>
    </View>
  )

  return (
    <PageEnter>
      <View style={[styles.root, { backgroundColor: p.felt }]} accessibilityLabel={scriptName(board.script, b.locale)}>
        <BoardBackground colour={b.boardColour}
          paused={!boardClear || tour.steps.length > 0} centreX={insets.left + columnWidth / 2} />
        <View ref={tableView} style={[styles.root, styles.row]}>
          {table}
        </View>
        <View nativeID="tour-plaque" onLayout={event => setClockHeight(event.nativeEvent.layout.height)} {...(footOccupied ? aside : {})}
          style={[styles.clockCorner, { right: insets.right + space.md, bottom: insets.bottom + space.md + replayHeight },
            footOccupied ? styles.aside : null]}>
          <PhasePlaque t={t} windowOpen={phaseAction && (phaseOpen || choosingSeats)}
            clock={clockProps}
            onPhase={phaseAction && board.clock.phase !== 'night' ? handlePhase : undefined}
            diedTonight={diedTonight}
            onStartDay={phaseAction && board.clock.phase === 'night' ? handleStartDay : undefined} />
        </View>
        {panelDocked && live ? <View pointerEvents="box-none" style={[styles.dockedPanel, {
          left: insets.left + (availableWidth - dockWidth) / 2, width: dockWidth, bottom: insets.bottom + space.xs }]}>
          {interaction.centerPanel}
        </View> : null}
        {arranging && live && !hasCenterPanel && turnDocked && seatCount > 1 && chosenSeat !== undefined ? <ArrangeControls docked={{ height: statusHeight - space.xs }}
          hint={t(trading ? 'board.arrangeTrading' : 'board.arrangeChosen', { name: board.seats.find(seat => seat.id === chosenSeat)?.name ?? '' })}
          style={[styles.dockedPanel, { left: insets.left + (availableWidth - dockWidth) / 2, width: dockWidth, bottom: insets.bottom + space.xs }]} /> : null}
        {actionsDocked ? <GameOverActions t={t} docked hint={revealHint} onPlayAgain={b.playAgain} onReplay={b.enterReplay} onHome={b.goHome}
          style={[styles.dockedPanel, styles.dockedActions, { left: insets.left, right: insets.right, bottom: insets.bottom + space.md }]} /> : null}
        {/* A finished game offers what it has under the result. Its corner keeps More only where a
            spectator view can be had or is open, or the town is shared, for those and the reveal. */}
        {live && (!over || secondWindow || watched || shared) ? <View onLayout={event => {
          const { width, height } = event.nativeEvent.layout
          setToolbarSize(sameSize({ width, height }))
        }}
          style={[styles.floatingToolbar, { top: insets.top + space.md, right: insets.right + space.md }]}>{toolbar}</View> : null}
        {/* Alone in its corner, away from Show a card and More: nothing puts an undone action
            back, so a tap aimed at another control must never land here. */}
        {live ? <View style={[styles.floatingToolbar, styles.undo, { top: insets.top + space.md, left: insets.left + space.md }]}>
          <EdgeButton icon="undo" label={t('common.undo')} onPress={() => undo?.()} disabled={!undo} />
        </View> : null}
        {/* Mounted in replay too, hidden, so the drawer remembers its position for the board session. */}
        <ReferenceDrawer shown={live} tab={referenceTab} viewport={availableWidth} upright={!landscape} seatsRight={seatsRight} board={tableView}
          seatTapsAct={!choosingSeats && !arranging} locator={canLocate ? locator : undefined}
          top={insets.top + toolbarHeight} right={insets.right} bottom={insets.bottom + space.sm}
          height={window.height - insets.top - insets.bottom - toolbarHeight - space.sm} bottomClearance={panelDocked ? layout.statusBand : clockHeight + space.md}
          onTabChange={changeReference} onOpen={openReference} onClose={closeReference} onReserve={setReservedWidth} />
        {live ? <PanelVisibilityContext.Provider value={panelVisibility}>
          <PanelActionsContext.Provider value={panelActions}>
            {panels[board.clock.phase]}
          </PanelActionsContext.Provider>
        </PanelVisibilityContext.Provider> : null}
        {b.lookingBack ? <>
          <View onLayout={event => {
            const { width, height } = event.nativeEvent.layout
            setExitSize(sameSize({ width, height }))
          }} style={[styles.replayControls, { top: insets.top + space.md, right: insets.right + space.md }]}>
            <Button label={t('history.exitReplay')} onPress={b.returnToPresent} icon="close" variant="text" />
          </View>
          {b.replay ? <ReplayBar steps={b.replay.steps} at={b.replay.at} bottom={insets.bottom} width={availableWidth} focused={b.focused} /> : null}
        </> : null}

        <ReminderPicker target={reminderTarget} onClose={closeReminder} onWriteNote={writeNoteFromReminder} />
        <NoteEditor target={noteTarget} onClose={closeNote} />
        <BluffPicker board={board} bluffs={view.bluffs} canEdit={live} showFirst={bluffsToShow} visible={bluffsOpen} onClose={closeBluffs} />
        <LooseCharacters board={board} disabled={b.lookingBack} visible={looseOpen} onClose={closeLoose} />
        <History visible={historyOpen && live} chapters={b.chapters} onClose={closeHistory} />
        <ShareTown visible={shareOpen && live} share={share} seats={view.seats} colour={b.boardColour} t={t}
          onOpenWindow={secondWindow ? openSpectators : undefined} onClose={closeShare} />
        <EndGame visible={endOpen} t={t} window={window}
          onClose={closeEnd} onEnd={winner => {
            if (b.lookingBack || over) return
            e.append({ kind: 'endGame', winner })
            setEndOpen(false)
            setPhaseOpen(false)
            setReferenceTab(null)
            interaction.cancelRequest()
            interaction.setSeatAction(undefined)
          }} />
        <Confirm
          visible={confirmHome}
          title={t('board.goHomeTitle')}
          message={t('board.goHomeMessage')}
          confirmLabel={t('board.goHomeConfirm')}
          cancelLabel={t('common.cancel')}
          onConfirm={() => {
            setConfirmHome(false)
            b.goHome()
          }}
          onCancel={cancelHome}
        />
        {live ? <Tour steps={tour.steps} t={t} firstGameAt={tour.firstGameAt} onSeen={tour.onSeen} /> : null}
        {interaction.card ? <BoardCard spec={interaction.card} colour={b.boardColour} bluffs={view.bluffs} onBluffs={openBluffsToShow} /> : null}
      </View>
    </PageEnter>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // Above the reference, so the first tap on a toolbar control acts while the paper is out.
  floatingToolbar: { position: 'absolute', zIndex: 6 },
  // The toolbar's frame around one control.
  undo: { padding: space.xxs, borderRadius: radius.control, backgroundColor: palette.felt, borderWidth: hairline,
    borderColor: palette.line, boxShadow: shadows.lifted },
  row: { flexDirection: 'row' },
  column: { flex: 1, minWidth: 0 },
  ring: { alignItems: 'center' },
  replayControls: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: space.sm, zIndex: 2 },
  // Loose characters and grants remain on the board; their picker lives in More.
  utilitiesOverlay: { position: 'absolute', right: space.md, height: tokenStripHeight, zIndex: 1, flexDirection: 'row', alignItems: 'center' },
  // The band along the foot holds the bluffs outside the ring; the geometry sets its height.
  statusBand: { position: 'absolute', left: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'flex-end', paddingHorizontal: space.md, paddingBottom: space.md, gap: space.sm },
  // The plaque holds the phase control, so it stays above an open reference like the toolbar.
  clockCorner: { position: 'absolute', zIndex: 6 },
  // Over the bluffs and clock while a vote runs; neither is needed until it ends.
  dockedPanel: { position: 'absolute', zIndex: 7 },
  dockedActions: { alignItems: 'center' },
  aside: { opacity: 0 },
  grant: { alignItems: 'center', width: tokenSize.corner + space.xl },
  grantName: { textAlign: 'center', width: tokenSize.corner + space.xl },
})
