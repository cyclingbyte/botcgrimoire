// The binding between the store and the scripts screen: the editions, the custom scripts and the
// Storyteller's own characters as rows in the UI locale, saving, keeping, exporting and
// deleting a custom script, and the words the ScriptSheet piece is handed. The pure work is in store/scriptSheet.ts and
// compose.ts; this hook only calls the store and translates.
import { useCallback, useMemo, useSyncExternalStore } from 'react'

import type { CustomScript, Homebrew, Locale, NightMarker, ScriptId, Translate } from '../../content'
import { editions, gameText } from '../../content'
import type { SavedCharacter, SavedScript, SavedScriptId } from '../../store'
import { mintScriptId, serializeScript, useStore } from '../../store'
import { minuteClock, nextRelativeTick, relativeTime } from './relativeTime'
import type { ArtSource } from '../../ui/Art'
import { listedLogo } from '../../ui/ScriptListRow'
import type { ScriptSheetLabels } from '../../ui/ScriptSheet'
import { teamWords } from './character'
import type { Draft } from './compose'
import { fileName, fileOf } from './compose'
import { downloadText } from '../../store/browser'
import type { CountRowLabels, TeamLabels } from '../../store/scriptSheet'
import { scriptCharacterCount, sheetLabels, sheetTeams, teamLabels } from '../../store/scriptSheet'

export interface EditionRow {
  readonly id: ScriptId
  readonly name: string
  readonly count: number // characters on the sheet, Travellers included
  readonly logo?: ArtSource
}

export interface CustomRow {
  readonly saved: SavedScript
  readonly name: string
  readonly count: number
  readonly edited: string // the edited time in the locale's words
  readonly logo?: ArtSource
}

export interface CharacterRow {
  readonly saved: SavedCharacter
  readonly name: string
  readonly team: string // the team's word in the locale
  readonly scripts: number // saved scripts that carry it
}

export interface Scripts {
  readonly locale: Locale
  readonly t: Translate
  readonly editions: readonly EditionRow[]
  readonly custom: readonly CustomRow[]
  readonly save: (draft: Draft) => Promise<SavedScript>
  readonly keep: (script: CustomScript) => Promise<SavedScript> // a script read from a file or a link
  readonly replace: (saved: SavedScript, script: CustomScript) => Promise<SavedScript> // the same, in a saved script's place
  readonly remove: (id: SavedScriptId) => Promise<void>
  readonly exportFile: (saved: SavedScript) => void
  readonly characters: readonly CharacterRow[] // by team, then name
  readonly saveCharacter: (character: Homebrew) => Promise<void>
  readonly removeCharacter: (id: string) => Promise<void>
}

const logoOf = (script: ScriptId | CustomScript): { readonly logo?: ArtSource } => {
  const logo = listedLogo(script)
  return logo === undefined ? {} : { logo }
}

const idleClock = () => () => {}

export const useScripts = (active = true): Scripts => {
  const store = useStore()
  const { t, saveScript, removeScript, characters, saveCharacter, removeCharacter } = store
  const locale = store.settings.locale

  const editionRows = useMemo(
    () =>
      editions.map(
        (e): EditionRow => ({
          id: e.id as ScriptId,
          name: gameText(locale).edition(e.id).name,
          count: scriptCharacterCount(e.id as ScriptId),
          ...logoOf(e.id as ScriptId),
        }),
      ),
    [locale],
  )

  const subscribeClock = useMemo(() => {
    if (!active || store.scripts.length === 0) return idleClock
    const timestamps = store.scripts.map((s) => s.updatedAt)
    return (onTick: () => void) => minuteClock.subscribe(onTick, (at) => nextRelativeTick(timestamps, at))
  }, [active, store.scripts])
  const now = useSyncExternalStore(subscribeClock, minuteClock.now, minuteClock.now)
  const custom = useMemo(() => {
    // "Just now" is capitalised to stand alone, so mid-sentence it needs its own phrase.
    const editedWords = (time: string) => time === t('common.justNow') ? t('scripts.editedJustNow') : t('scripts.edited', { time })
    return store.scripts.map(
      (saved): CustomRow => ({
        saved,
        name: saved.script.name,
        count: scriptCharacterCount(saved.script),
        edited: editedWords(relativeTime(saved.updatedAt, now, t, locale)),
        ...logoOf(saved.script),
      }),
    )
  }, [store.scripts, locale, t, now])

  const save = useCallback(
    async (draft: Draft) => {
      const own = characters.map((c) => c.character)
      const saved: SavedScript = { id: draft.id ?? mintScriptId(), script: fileOf(draft, own), updatedAt: Date.now() }
      await saveScript(saved)
      return saved
    },
    [saveScript, characters],
  )

  const keep = useCallback(
    async (script: CustomScript) => {
      const saved: SavedScript = { id: mintScriptId(), script, updatedAt: Date.now() }
      await saveScript(saved)
      return saved
    },
    [saveScript],
  )

  // A newer version of a saved script, handed back from another device: it keeps the saved one's
  // place in the list. Games played on the old one keep their own copy.
  const replace = useCallback(
    async (old: SavedScript, script: CustomScript) => {
      const saved: SavedScript = { id: old.id, script, updatedAt: Date.now() }
      await saveScript(saved)
      return saved
    },
    [saveScript],
  )

  const characterRows = useMemo(() => {
    const teamWord = teamWords(t)
    const carriedBy = (id: string) => store.scripts.filter((s) => s.script.items.some((item) => typeof item !== 'string' && item.id === id)).length
    return [...characters]
      .sort((a, b) => sheetTeams.indexOf(a.character.team) - sheetTeams.indexOf(b.character.team) || a.character.name.localeCompare(b.character.name, locale))
      .map((saved): CharacterRow => ({ saved, name: saved.character.name, team: teamWord[saved.character.team], scripts: carriedBy(saved.character.id) }))
  }, [characters, store.scripts, t, locale])

  const exportFile = useCallback((saved: SavedScript) => {
    downloadText(fileName(saved.script.name), serializeScript(saved.script))
  }, [])

  return useMemo(
    () => ({ locale, t, editions: editionRows, custom, save, keep, replace, remove: removeScript, exportFile, characters: characterRows, saveCharacter, removeCharacter }),
    [locale, t, editionRows, custom, save, keep, replace, removeScript, exportFile, characterRows, saveCharacter, removeCharacter],
  )
}

// Every word the sheet prints that is not a character's own: the team bands, the count table's
// rows, the markers, the headings.
export interface SheetWords {
  readonly teams: TeamLabels
  readonly countRows: CountRowLabels
  readonly marker: (kind: NightMarker) => string
  readonly labels: ScriptSheetLabels
}

export const useSheetWords = (): SheetWords => {
  const t = useStore().t
  return useMemo(() => {
    return {
      teams: teamLabels(t),
      countRows: { townsfolk: t('scripts.townsfolk'), outsiders: t('scripts.outsiders'), minions: t('scripts.minions'), demon: t('scripts.demon') },
      marker: (kind) => t(`scripts.${kind}`),
      labels: sheetLabels(t),
    }
  }, [t])
}
