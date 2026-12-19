import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'

import { useStore } from '../../store'
import { describeGame } from '../../store/gameSummary'
import { isGameOver } from '../../store/gameTiming'
import { townPagePath } from '../../store/townProtocol'
import { randomHomeCharacters } from './artwork'

export const useHome = () => {
  const { t, ready, games, settings, session, returnToPresent } = useStore()
  const router = useRouter()
  const focused = useIsFocused()
  const [artwork, setArtwork] = useState<{ readonly characters: ReturnType<typeof randomHomeCharacters>; readonly visit: number }>()
  useFocusEffect(useCallback(() => {
    const characters = randomHomeCharacters()
    setArtwork(previous => ({ characters, visit: (previous?.visit ?? 0) + 1 }))
  }, []))
  // The game to resume is the most recently played one that has not ended. Games arrive newest
  // first, so scanning from the tail of each log avoids reducing finished games on startup,
  // and freezing the list while blurred avoids reducing on every edit made on the board above.
  const [shownGames, setShownGames] = useState(games)
  if (focused && shownGames !== games) setShownGames(games)
  const row = useMemo(() => {
    const game = shownGames.find(game => !isGameOver(game.log))
    return game ? describeGame(game, t, settings.locale) : undefined
  }, [shownGames, t, settings.locale])
  // Every edit on the board behind Home hands this game a new row; the action changes only when
  // what it says does.
  const id = row?.id
  const detail = row && `${row.name} · ${row.phase}`
  const a11y = row?.a11y
  const current = useMemo(() => (id !== undefined && detail !== undefined && a11y !== undefined ? { id, detail, a11y } : undefined),
    [id, detail, a11y])
  // A device with no saved game is a first visit, often from a search: it is offered what the app is.
  const newcomer = games.length === 0
  const openId = session?.game.id
  // Stable handlers let the memoized buttons skip the renders an edit on the board causes.
  const resume = useCallback(() => {
    if (!current) return
    // A game left open in replay resumes at its present, as it does from History.
    if (openId === current.id) returnToPresent()
    router.push(`/game/${current.id}`)
  }, [current, openId, returnToPresent, router])
  const navigate = useMemo(() => ({
    newGame: () => router.push('/new'),
    openHistory: () => router.push('/history'),
    openScripts: () => router.push('/scripts'),
    openSettings: () => router.push('/settings'),
    openFeedback: () => router.push('/settings?section=feedback'),
  }), [router])
  // Joining a town is a window over Home. The town's page sends a screen here with `?join` when
  // it has no code to follow, so the window is open on arriving; the town then takes this
  // address's place, and Back from it never reopens the window.
  const { join: asked } = useLocalSearchParams<{ join?: string }>()
  const sent = asked !== undefined
  const [joining, setJoining] = useState(false)
  const joinTown = useCallback(() => setJoining(true), [])
  const closeJoin = useCallback(() => {
    setJoining(false)
    if (sent) router.setParams({ join: undefined })
  }, [sent, router])
  const enterTown = useCallback((code: string) => {
    setJoining(false)
    if (sent) router.replace(townPagePath(code))
    else router.push(townPagePath(code))
  }, [sent, router])
  // What's new is a window over Home, as joining a town is.
  const [newsOpen, setNewsOpen] = useState(false)
  const openNews = useCallback(() => setNewsOpen(true), [])
  const closeNews = useCallback(() => setNewsOpen(false), [])
  return { t, locale: settings.locale, ready, artwork, newsOpen, openNews, closeNews, current, newcomer, resume, ...navigate, joining: joining || sent, joinTown, closeJoin, enterTown }
}
