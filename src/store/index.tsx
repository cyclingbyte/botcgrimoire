// The React binding (docs/store.md): one context with the session, the derived board, the
// cursor's operations, the list of saved games, the custom scripts and characters, the settings,
// and the translator bound to the locale.
// No store library, nothing that is not the session or a view of it; the one channel between
// windows only says which game was written.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import type { Homebrew, Locale, Script, Translate } from '../content'
import { isLocaleLoaded, loadLocale, registerHomebrew } from '../content'
import type { Grimoire, Payload, SeatId } from '../engine'
import type { SavedScript, SavedScriptId } from './customScripts'
import * as db from './db'
import type { SavedCharacter } from './homebrew'
import { registryOf } from './homebrew'
import type { DayTimerAction } from './dayTimer'
import type { Draw } from './draw'
import type { ContentMismatch, GameId, SavedGame } from './saved'
import { contentMismatch, newGame } from './saved'
import { writeOpenBallot } from './openBallot'
import * as cursor from './session'
import type { Session } from './session'
import type { Settings } from './settings'
import { defaultSettings, withDefaults } from './settings'
import { forgetHostedTown } from './town'
import { useGameSync } from './useGameSync'
import { usePlayClock } from './usePlayClock'
import { usePreferences } from './usePreferences'

export type { SavedScript, SavedScriptId } from './customScripts'
export { mintScriptId, namesake, sameScriptFile, serializeScript } from './customScripts'
export { flushDraftSync, getDraft, getDrafts, putDraft } from './db'
export type { Draw, DrawToken } from './draw'
export type { SavedCharacter } from './homebrew'
export { mintCharacterId } from './homebrew'
export type { GameId, SavedGame } from './saved'
export { boardOf, canUndo, inLocale } from './session'
export { browserName, isInstalled, shortVersion, watchBuildVersion } from './device'
export type { Hints } from './settings'

export interface Store {
  readonly ready: boolean
  readonly games: readonly SavedGame[]
  readonly scripts: readonly SavedScript[] // the custom scripts on this device, newest edit first
  readonly saveScript: (script: SavedScript) => Promise<void> // replaces the one with the same id
  readonly removeScript: (id: SavedScriptId) => Promise<void>
  readonly characters: readonly SavedCharacter[] // the Storyteller's own homebrew, newest edit first
  readonly saveCharacter: (character: Homebrew) => Promise<void> // also updates the saved scripts carrying it
  readonly removeCharacter: (id: string) => Promise<void>
  readonly showScript: (script: Script | undefined) => void // the script on screen, whose homebrew art draws even before it is saved
  readonly settings: Settings
  readonly setSettings: (patch: Partial<Settings>) => void
  readonly session?: Session
  readonly board?: Grimoire
  readonly contentMismatch?: ContentMismatch // the open game was played on other content
  readonly open: (id: GameId) => Promise<boolean>
  readonly close: () => void
  readonly setPlaying: (id: GameId | undefined) => void
  readonly playStartedAt?: number // the current active interval, never persisted without an end
  readonly create: (script: Script, initial?: { readonly payloads?: readonly Payload[]; readonly draw?: Draw }) => Promise<GameId>
  readonly remove: (id: GameId) => Promise<void>
  readonly importGame: (text: string) => Promise<GameId>
  readonly append: (payload: Payload) => void
  readonly appendAll: (payloads: readonly Payload[]) => void // one commit
  readonly deal: (payloads: readonly Payload[]) => void // one commit that also empties the bag
  readonly undo: () => void
  readonly redo: () => void
  readonly lookAt: (n: number) => void
  readonly returnToPresent: () => void
  readonly updateDayTimer: (action: DayTimerAction) => void
  readonly setDraw: (draw: Draw | undefined) => void // the bag set aside for the players to draw
  readonly reveal: (seats: readonly SeatId[] | 'all' | 'bluffs') => void // turn tokens, or the bluffs, face up for the spectators, after the ending
  readonly t: Translate
}

const StoreContext = createContext<Store | undefined>(undefined)

// `page` matches the exported HTML; only the initial entry can seed an unset preference.
export const StoreProvider = ({ children, page }: { readonly children: ReactNode; readonly page?: Locale | undefined }) => {
  const initialPage = useRef(page)
  const [ready, setReady] = useState(false)
  const [games, setGames] = useState<readonly SavedGame[]>([])
  const [scripts, setScripts] = useState<readonly SavedScript[]>([])
  const [characters, setCharacters] = useState<readonly SavedCharacter[]>([])
  const { settings, setSettings, initialize, localeVersion, t } = usePreferences(page)
  const [session, setSession] = useState<Session | undefined>(undefined)
  // The session as of the last change, not the last render: an append made right after another
  // in the same tick, or right after `create`, builds on the log those left rather than the one
  // this render captured.
  const live = useRef<Session | undefined>(undefined)
  // What the homebrew registry is built from, as of the last write rather than the last render.
  // Registering happens beside each state change, never during a render, so a screen reads the
  // records its new state needs and the art pieces subscribed to the registry hear of it.
  const held = useRef<{ games: readonly SavedGame[]; scripts: readonly SavedScript[]; characters: readonly SavedCharacter[] }>({ games: [], scripts: [], characters: [] })
  const reading = useRef<Script | undefined>(undefined)
  const register = useCallback(() => {
    const { games, scripts, characters } = held.current
    registerHomebrew(registryOf(games, scripts, characters, live.current?.game.script, reading.current))
  }, [])
  const showScript = useCallback((script: Script | undefined) => {
    if (reading.current === script) return
    reading.current = script
    register()
  }, [register])
  const replace = useCallback((next: Session | undefined) => {
    const script = live.current?.game.script
    live.current = next
    if (next?.game.script !== script) register()
    setSession(next)
  }, [register])

  // Keep the other rows' identities so their cards need no new reduction behind the board.
  const updateGame = useCallback((game: SavedGame, quiet = false) => {
    const games = held.current.games
    const previous = games.find(g => g.id === game.id)
    const next = previous ? games.map(g => g === previous ? game : g) : [game, ...games]
    if (previous?.updatedAt !== game.updatedAt) next.sort((a, b) => b.updatedAt - a.updatedAt)
    held.current = { ...held.current, games: next }
    if (!quiet) setGames(next)
  }, [])
  const forgetGame = useCallback((id: GameId) => {
    const nextGames = held.current.games.filter((g) => g.id !== id)
    if (nextGames.length !== held.current.games.length) {
      held.current = { ...held.current, games: nextGames }
      register()
      setGames(nextGames)
    }
  }, [register])
  const currentSession = useCallback(() => live.current, [])
  const publishGames = useCallback(() => setGames(held.current.games), [])
  const { save, remember, release, announce, leave, reread, inTurn } = useGameSync(currentSession, replace, updateGame, forgetGame)
  const { change, pause, recover, markLoaded, playStartedAt, setPlaying } =
    usePlayClock(session, currentSession, save, publishGames, reread, announce)

  useEffect(() => {
    let alive = true
    void (async () => {
      const pageLocale = initialPage.current
      const preloadPage = pageLocale && !isLocaleLoaded(pageLocale) ? loadLocale(pageLocale).catch(() => {}) : undefined
      let targetLocale = defaultSettings(pageLocale).locale
      try {
        await recover()
        const initial = await db.loadInitial(Date.now())
        if (!alive) return
        const loaded = withDefaults(initial.settings, pageLocale)
        targetLocale = loaded.locale
        const neededChunk = !isLocaleLoaded(targetLocale)
        if (targetLocale === pageLocale && preloadPage) await preloadPage
        else if (neededChunk) await loadLocale(targetLocale).catch(() => {})
        if (!alive) return
        // Keep the first language across later visits without blocking initial readiness.
        if (loaded.locale !== initial.settings?.locale) {
          void db.putSettings({ locale: loaded.locale }, { ifLocale: initial.settings?.locale }).catch(() => {})
        }
        held.current = { games: initial.games, scripts: initial.scripts, characters: initial.characters }
        register()
        initialize(loaded, neededChunk)
        setGames(initial.games)
        setScripts(initial.scripts)
        setCharacters(initial.characters)
      } catch {
        // Storage refused, as in some private windows: keep the defaults and an empty list, so
        // screens waiting on `ready` still open instead of waiting forever.
        const neededChunk = !isLocaleLoaded(targetLocale)
        if (preloadPage) await preloadPage
        else if (neededChunk) await loadLocale(targetLocale).catch(() => {})
        if (alive && neededChunk) initialize(defaultSettings(pageLocale), true)
      }
      if (alive) setReady(true)
    })()
    return () => {
      alive = false
    }
  }, [register, recover, initialize])

  // In turn with the writes, so the copy opened is never older than one this window wrote.
  const open = useCallback(
    (id: GameId) => {
      const prevId = live.current?.game.id
      pause()
      if (prevId !== id) release(prevId)
      return new Promise<boolean>((resolve) => inTurn(async () => {
        await recover()
        const game = await db.getGame(id).catch(() => undefined)
        if (!game) { resolve(false); return }
        remember(game)
        markLoaded(id)
        replace(cursor.openSession(game))
        resolve(true)
      }))
    },
    [replace, pause, inTurn, recover, remember, release, markLoaded],
  )

  const close = useCallback(() => {
    const closedId = live.current?.game.id
    pause()
    markLoaded(undefined)
    replace(undefined)
    cursor.releaseSessionCache('all')
    release(closedId)
  }, [replace, pause, release, markLoaded])

  const create = useCallback(
    async (script: Script, initial?: { readonly payloads?: readonly Payload[]; readonly draw?: Draw }) => {
      const prevId = live.current?.game.id
      pause()
      release(prevId)
      const now = Date.now()
      let opened = cursor.openSession(newGame(script, now))
      if (initial?.payloads && initial.payloads.length > 0) opened = cursor.appendAll(opened, initial.payloads, now)
      if (initial?.draw) opened = cursor.setDraw(opened, initial.draw)
      const game = opened.game
      await db.putGame(game)
      remember(game)
      markLoaded(game.id)
      updateGame(game)
      register()
      replace(opened)
      return game.id
    },
    [replace, register, pause, remember, release, markLoaded, updateGame],
  )

  const remove = useCallback(
    async (id: GameId) => {
      await db.deleteGame(id)
      forgetHostedTown(id)
      writeOpenBallot(id, undefined)
      announce(id)
      leave(id)
    },
    [leave, announce],
  )

  const saveScript = useCallback(
    async (script: SavedScript) => {
      const nextScripts = await db.putScript(script)
      held.current = { ...held.current, scripts: nextScripts }
      register()
      setScripts(nextScripts)
    },
    [register],
  )
  const removeScript = useCallback(
    async (id: SavedScriptId) => {
      const nextScripts = await db.deleteScript(id)
      held.current = { ...held.current, scripts: nextScripts }
      register()
      setScripts(nextScripts)
    },
    [register],
  )

  // A saved script carries a copy of each character it uses, so it follows the edit; a game keeps
  // the copy it was created with.
  const saveCharacter = useCallback(
    async (character: Homebrew) => {
      const { characters: nextCharacters, scripts: nextScripts } = await db.putCharacter({ character, updatedAt: Date.now() })
      held.current = {
        ...held.current,
        characters: nextCharacters,
        ...(nextScripts ? { scripts: nextScripts } : {}),
      }
      register()
      setCharacters(nextCharacters)
      if (nextScripts) setScripts(nextScripts)
    },
    [register],
  )
  const removeCharacter = useCallback(
    async (id: string) => {
      const nextCharacters = await db.deleteCharacter(id)
      held.current = { ...held.current, characters: nextCharacters }
      register()
      setCharacters(nextCharacters)
    },
    [register],
  )

  const importGame = useCallback(
    async (text: string) => {
      const game = await db.importGameRecord(text)
      announce(game.id)
      updateGame(game)
      register()
      return game.id
    },
    [register, announce, updateGame],
  )

  const append = useCallback(
    (payload: Payload) => {
      const now = Date.now()
      change((s) => cursor.append(s, payload, now))
    },
    [change],
  )
  const appendAll = useCallback(
    (payloads: readonly Payload[]) => {
      const now = Date.now()
      change((s) => cursor.appendAll(s, payloads, now))
    },
    [change],
  )
  const deal = useCallback(
    (payloads: readonly Payload[]) => {
      const now = Date.now()
      change((s) => cursor.deal(s, payloads, now))
    },
    [change],
  )
  const undo = useCallback(() => {
    const now = Date.now()
    change((s) => cursor.undo(s, now))
  }, [change])
  const redo = useCallback(() => {
    const now = Date.now()
    change((s) => cursor.redo(s, now))
  }, [change])
  const lookAt = useCallback(
    (n: number) => {
      pause()
      const now = Date.now()
      if (live.current?.game.dayTimer) change((s) => cursor.updateDayTimer(s, 'pause', now))
      if (live.current) replace(cursor.lookAt(live.current, n))
    },
    [replace, pause, change],
  )
  const updateDayTimer = useCallback((action: DayTimerAction) => {
    const now = Date.now()
    change((s) => cursor.updateDayTimer(s, action, now))
  }, [change])
  const setDraw = useCallback((draw: Draw | undefined) => {
    change((s) => cursor.setDraw(s, draw))
  }, [change])
  const reveal = useCallback((seats: readonly SeatId[] | 'all' | 'bluffs') => {
    change((s) => cursor.reveal(s, seats))
  }, [change])
  const returnToPresent = useCallback(() => {
    cursor.releaseSessionCache('looked')
    if (live.current) replace(cursor.returnToPresent(live.current))
  }, [replace])

  // Present for as long as the game is open and gone with it. The pin never changes while a
  // game is open, so this is one report per open, on the game's own content record.
  const gameContent = session?.game.content
  const mismatch = useMemo(() => (gameContent ? contentMismatch({ content: gameContent }) : undefined), [gameContent])
  const locale: Locale = settings.locale
  const sessionScript = session?.game.script
  const sessionLog = session?.game.log
  const sessionLookingAt = session?.lookingAt
  const board = useMemo(
    () => {
      void localeVersion
      return sessionScript !== undefined && sessionLog !== undefined
        ? cursor.inLocale(cursor.boardOf({
            game: { script: sessionScript, log: sessionLog } as SavedGame,
            redo: [],
            ...(sessionLookingAt !== undefined ? { lookingAt: sessionLookingAt } : {}),
          }), locale)
        : undefined
    },
    [sessionScript, sessionLog, sessionLookingAt, locale, localeVersion],
  )

  const value = useMemo<Store>(
    () => ({
      ready,
      games,
      scripts,
      saveScript,
      removeScript,
      characters,
      saveCharacter,
      removeCharacter,
      showScript,
      settings,
      setSettings,
      ...(session ? { session } : {}),
      ...(board ? { board } : {}),
      ...(mismatch ? { contentMismatch: mismatch } : {}),
      open,
      close,
      setPlaying,
      ...(playStartedAt !== undefined ? { playStartedAt } : {}),
      create,
      remove,
      importGame,
      append,
      appendAll,
      deal,
      undo,
      redo,
      lookAt,
      returnToPresent,
      updateDayTimer,
      setDraw,
      reveal,
      t,
    }),
    [
      ready,
      games,
      scripts,
      saveScript,
      removeScript,
      characters,
      saveCharacter,
      removeCharacter,
      showScript,
      settings,
      setSettings,
      session,
      setPlaying,
      playStartedAt,
      board,
      mismatch,
      open,
      close,
      create,
      remove,
      importGame,
      append,
      appendAll,
      deal,
      undo,
      redo,
      lookAt,
      returnToPresent,
      updateDayTimer,
      setDraw,
      reveal,
      t,
    ],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export const useStore = (): Store => {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore outside of StoreProvider')
  return store
}
