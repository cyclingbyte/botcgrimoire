import type { SavedScript } from './customScripts'
import { openDb, request } from './database'
import { maintainGame, PURGE_AFTER_MS } from './gamesDb'
import type { SavedCharacter } from './homebrew'
import { CHARACTERS_KEY, charactersNow, newestFirst, SCRIPTS_KEY, scriptsNow, updateLists } from './libraryDb'
import type { GameId, SavedGame } from './saved'
import { migrate } from './saved'
import type { Settings } from './settings'
import { SETTINGS_KEY } from './settingsDb'

export { closeDb } from './database'
export { addPlayTime, deleteGame, getGame, importGame, importGameRecord, listGames, purgeDeleted, PURGE_AFTER_MS, putGame, putGameOn, sameRecord, sameValue } from './gamesDb'
export { deleteCharacter, deleteScript, listCharacters, listScripts, putCharacter, putScript } from './libraryDb'
export { flushDraftSync, getDraft, getDrafts, getSettings, putDraft, putSettings } from './settingsDb'
export type { DraftSlot } from './settingsDb'

// Reads settings, saved lists and every game in one readonly transaction on startup, so cold start
// never scans the games store twice or waits on serial transaction waves. Legacy deletions and
// migrations finish asynchronously in the background without blocking first interaction.
export const loadInitial = async (now: number): Promise<{
  readonly settings: Partial<Settings> | undefined
  readonly games: readonly SavedGame[]
  readonly scripts: readonly SavedScript[]
  readonly characters: readonly SavedCharacter[]
}> => {
  const db = await openDb()
  const tx = db.transaction(['settings', 'games'], 'readonly')
  const settingsStore = tx.objectStore('settings')
  const gamesStore = tx.objectStore('games')
  const [savedSettings, rawScripts, rawCharacters, rawGames] = await Promise.all([
    request<Partial<Settings> | undefined>(settingsStore.get(SETTINGS_KEY)),
    request<unknown>(settingsStore.get(SCRIPTS_KEY)),
    request<unknown>(settingsStore.get(CHARACTERS_KEY)),
    request<unknown[]>(gamesStore.getAll()),
  ])

  const games: SavedGame[] = []
  const maintenance: GameId[] = []
  for (const raw of rawGames) {
    const maybe = raw as { id?: GameId; deletedAt?: number; version?: number }
    if (maybe.deletedAt !== undefined && now - maybe.deletedAt > PURGE_AFTER_MS && maybe.id) {
      maintenance.push(maybe.id)
      continue
    }
    try {
      const game = migrate(raw)
      if (maybe.version !== game.version) maintenance.push(game.id)
      if (game.deletedAt === undefined) games.push(game)
    } catch {
      // kept as is, invisible until a later version can read it
    }
  }
  games.sort((a, b) => b.updatedAt - a.updatedAt)

  const scriptList: readonly SavedScript[] = Array.isArray(rawScripts) ? newestFirst(rawScripts as SavedScript[]) : []
  const scripts = scriptsNow(scriptList)
  const scriptsChanged = scripts.some((item, i) => item !== scriptList[i])

  const characterList: readonly SavedCharacter[] = Array.isArray(rawCharacters) ? newestFirst(rawCharacters as SavedCharacter[]) : []
  const characters = charactersNow(characterList)
  const charactersChanged = characters.some((item, i) => item !== characterList[i])

  for (const id of maintenance) void maintainGame(id, now).catch(() => {})
  if (scriptsChanged) void updateLists([SCRIPTS_KEY], ([stored = []]) => [scriptsNow(stored)]).catch(() => {})
  if (charactersChanged) void updateLists([CHARACTERS_KEY], ([stored = []]) => [charactersNow(stored)]).catch(() => {})

  return { settings: savedSettings, games, scripts, characters }
}
