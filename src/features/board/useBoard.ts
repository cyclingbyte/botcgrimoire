// The board bound to the store: the open game, its view for the ring and the corners, the clock's
// facts, and the edge's callbacks. The component reads this and draws; the store appends. What
// is transient (a dialog open, a sheet open) stays in the component.
import { useIsFocused, useRouter } from 'expo-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { BoardColour, Locale, Translate } from '../../content'
import type { Grimoire, SeatId } from '../../engine'
import type { GameId } from '../../store'
import { canUndo, useStore } from '../../store'
import type { Chapter } from '../../store/chronicle'
import { chronicleOf, hasRecordedHistory } from '../../store/chronicle'
import { homePath } from '../../ui/homePath'
import type { BoardView } from './board'
import { boardView } from './board'
import type { ReplayStep } from './replay'
import { replaySteps, stepAt } from './replay'
import { elapsedClockStart, elapsedPlayTime, gameClock } from '../../store/gameTiming'
import { phaseLabel as phaseOf } from '../../store/gameSummary'
import { replayStart } from '../../store/replay'

export interface BoardBinding {
  readonly boardColour: BoardColour
  readonly locale: Locale
  readonly t: Translate
  readonly focused: boolean
  readonly missing: boolean // the store has no game under this id
  readonly board?: Grimoire // undefined while the game opens
  readonly view?: BoardView
  readonly phaseLabel: string // "Night 2", "Day 2", "Setup", "Game over"
  readonly statusPhase: 'setup' | 'day' | 'night' // retain the last played phase after ending
  readonly elapsedMs?: number
  readonly elapsedStartedAt?: number
  readonly lookingBack: boolean // every appending control is disabled while set
  readonly replay?: { readonly steps: readonly ReplayStep[]; readonly at: number } // while looking back: the steps and the one shown
  readonly undo?: () => void // while the live game has an action after its opening table
  readonly returnToPresent: () => void
  readonly enterReplay: () => void
  readonly hasHistory: boolean // whether History has at least one chapter to show
  readonly chapters: readonly Chapter[] // the live game's nights and days with something recorded
  readonly goHome: () => void
  readonly playAgain: () => void // a new game for the same players, from the script list
  readonly revealed: readonly SeatId[] // after the ending, the seats turned face up for the spectators
  readonly bluffsRevealed: boolean // after the ending, the bluffs turned face up for the spectators
  readonly reveal: (seats: readonly SeatId[] | 'all' | 'bluffs') => void
}

const noChapters: readonly Chapter[] = []

export const useBoard = (raw: string, replayFrom: boolean | 'history' = false, wantChapters = true): BoardBinding => {
  const replay = !!replayFrom
  // The route hands over a string; it is the game id the store minted.
  const id = raw as GameId
  const store = useStore()
  const router = useRouter()
  const [missing, setMissing] = useState(false)
  const session = store.session
  const open = session?.game.id === id
  const t = store.t
  const focused = useIsFocused()
  const lookingBack = replay || (open && session?.lookingAt !== undefined)
  const setPlaying = store.setPlaying
  useEffect(() => {
    if (!open || !focused || lookingBack) return
    setPlaying(id)
    return () => setPlaying(undefined)
  }, [id, open, focused, lookingBack, setPlaying])

  const lookAt = store.lookAt
  // The router applies a params change only after the next commit, so leaving a replay clears
  // the cursor while the address still says replay. Until the flag drops, the replay must not
  // start over.
  const leaving = useRef(false)
  useEffect(() => {
    if (!replay) leaving.current = false
    else if (!leaving.current && focused && open && session && session.lookingAt === undefined) lookAt(replayStart(session.game.log))
  }, [replay, focused, open, session, lookAt])

  // Only the route in front opens its game: a board left in the stack behind history, or behind
  // another game's board, would otherwise reopen its own game every time the front one did.
  useEffect(() => {
    if (open || !focused) return
    void store.open(id).then((found) => setMissing(!found))
    // The store's identity changes on every commit; only the id, the open flag and focus matter here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, open, focused])

  const board = open ? store.board : undefined
  const log = open ? session?.game.log : undefined
  const locale = store.settings.locale
  const cursor = open ? session?.lookingAt : undefined
  const visibleLog = useMemo(() => (!log ? undefined : cursor === undefined ? log : log.slice(0, cursor)), [log, cursor])
  const view = useMemo(() => (board && visibleLog ? boardView(board, visibleLog, locale) : undefined), [board, visibleLog, locale])
  const script = open ? session?.game.script : undefined
  const looking = cursor !== undefined
  const chapters = useMemo(() => (wantChapters && log && script ? chronicleOf(log, script).chapters : noChapters), [wantChapters, log, script])
  const hasHistory = useMemo(
    () => (wantChapters ? chapters.length > 0 : Boolean(log && script && hasRecordedHistory(log, script))),
    [wantChapters, chapters, log, script],
  )
  // The steps hang on the log, not the cursor, so stepping through them reads them once.
  const steps = useMemo(() => (looking && log && script ? replaySteps(log, script, locale) : undefined), [looking, log, script, locale])
  const at = steps && cursor !== undefined ? stepAt(steps, cursor) : undefined
  // Every way into a replay lands on a step, so the slider, the arrows and the board agree: a
  // log that ends on edits the board does not draw would otherwise open past the last step.
  useEffect(() => {
    const step = at !== undefined ? steps?.[at] : undefined
    if (step && step.cursor !== cursor) lookAt(step.cursor)
  }, [steps, at, cursor, lookAt])

  const clock = board?.clock
  const phaseLabel = useMemo(() => (clock ? phaseOf(clock, t) : ''), [clock, t])

  const goHome = useCallback(() => {
    store.close()
    router.replace(lookingBack ? '/history' : homePath(locale))
  }, [store, router, lookingBack, locale])
  const returnToPresent = useCallback(() => {
    leaving.current = replay
    store.returnToPresent()
    if (replayFrom === 'history') {
      if (router.canGoBack()) router.back()
      else router.replace(`/history/${id}`)
    } else router.setParams({ replay: undefined })
  }, [router, store, replay, replayFrom, id])
  const enterReplay = useCallback(() => router.setParams({ replay: '1' }), [router])
  const playAgain = useCallback(() => {
    store.close()
    router.replace({ pathname: '/new', params: { from: id } })
  }, [store, router, id])

  const statusPhase = useMemo<'setup' | 'day' | 'night'>(() => {
    if (clock?.phase !== 'over') return clock?.phase ?? 'setup'
    const lastPhase = visibleLog?.findLast(event => event.kind === 'phase' && event.to !== 'over')
    return lastPhase?.kind === 'phase' && lastPhase.to !== 'over' ? lastPhase.to : 'setup'
  }, [clock?.phase, visibleLog])
  const game = open ? session?.game : undefined
  const elapsedMs = useMemo(() => {
    if (!game || !visibleLog) return undefined
    const stoppedAt = cursor !== undefined ? visibleLog.at(-1)?.recordedAt : gameClock(visibleLog).endedAt
    return elapsedPlayTime(game, visibleLog, stoppedAt)
  }, [game, visibleLog, cursor])
  const elapsedStartedAt = game && focused && !lookingBack
    ? elapsedClockStart(game, store.playStartedAt) : undefined

  return {
    boardColour: store.settings.boardColour,
    locale,
    t,
    focused,
    missing,
    ...(board ? { board } : {}),
    ...(view ? { view } : {}),
    phaseLabel,
    statusPhase,
    ...(elapsedMs !== undefined ? { elapsedMs } : {}),
    ...(elapsedStartedAt !== undefined ? { elapsedStartedAt } : {}),
    lookingBack,
    ...(steps && at !== undefined ? { replay: { steps, at } } : {}),
    ...(open && session && canUndo(session) ? { undo: store.undo } : {}),
    returnToPresent,
    enterReplay,
    hasHistory,
    chapters,
    goHome,
    playAgain,
    revealed: (open ? session?.game.revealed : undefined) ?? noSeats,
    bluffsRevealed: (open ? session?.game.bluffsRevealed : undefined) ?? false,
    reveal: store.reveal,
  }
}

const noSeats: readonly SeatId[] = []
