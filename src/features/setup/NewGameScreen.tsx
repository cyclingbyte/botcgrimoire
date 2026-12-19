import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import type { CharacterId, Script, ScriptId } from '../../content'
import { editionAuthor, editions, gameText, scriptAuthor } from '../../content'
import { editionArt } from '../../content/generated/art'
import type { SeatId } from '../../engine'
import type { GameId, SavedGame } from '../../store'
import { boardOf, useStore } from '../../store'
import { moveHostedTown } from '../../store/town'
import { artIds, listed, scriptCharacterCount } from '../../store/scriptSheet'
import { useBackStep } from '../../ui/back'
import { Button } from '../../ui/Button'
import { Enter } from '../../ui/Enter'
import { backOrHome } from '../../ui/homePath'
import { preloadArt } from '../../ui/preloadArt'
import { Screen } from '../../ui/Screen'
import { ScriptListRow, listedLogo, scriptDetails } from '../../ui/ScriptListRow'
import { SectionTitle } from '../../ui/Section'
import { space } from '../../ui/theme'
import { SetupScriptSheet } from './SetupScriptSheet'
import { chosenTokens, fillBag } from './draw'
import { looseEvents, openingEvents, scriptLoose, tableNames, trimBag } from './setup'

// The script sheet's New game names its script in the address, an edition by its id and a saved
// script by its own, and this page then opens on that script's bag. It waits for the store: a
// saved script is only there once the store has loaded, and the first render has to match the
// exported page, which is the list. Play again names the finished game, whose players then
// take the new seats in the order they sat.
export const NewGameScreen = () => {
  const { ready, scripts, games } = useStore()
  const { script: named, from } = useLocalSearchParams<{ script?: string; from?: string }>()
  const preset: Script | undefined = !ready || !named ? undefined
    : editions.some(e => e.id === named) ? named as ScriptId : scripts.find(saved => saved.id === named)?.script
  const source = ready && from ? games.find(game => game.id === from) : undefined
  const seats = useMemo(() => source ? boardOf({ game: source, redo: [] }).seats : undefined, [source])
  const again = seats && seats.length <= 20 && source ? { from: source.id, players: seats.map(seat => seat.name), kept: seats.map(seat => seat.id) } : undefined
  return <NewGame key={preset ? named : ''} {...(preset ? { preset } : {})} {...(again ? { again } : {})} />
}

// The game Play again came from: its players' names and seats, in the order they sat.
interface Again {
  readonly from: GameId
  readonly players: readonly string[]
  readonly kept: readonly SeatId[]
}

const NewGame = ({ preset, again }: { readonly preset?: Script; readonly again?: Again }) => {
  const players = again?.players
  const store = useStore()
  const { t } = store
  const router = useRouter()
  const [script, setScript] = useState(preset)
  const locale = store.settings.locale
  const games = store.games
  const art = useMemo(() => (script ? artIds(script, locale) : []), [script, locale])
  useEffect(() => (art.length > 0 ? preloadArt(art) : undefined), [art])
  // A group usually meets at the same size, so the last table is the best guess for this one.
  const lastTable = useMemo(() => {
    const latest = games.reduce<SavedGame | undefined>((a, g) => !a || g.createdAt > a.createdAt ? g : a, undefined)
    const seats = latest ? boardOf({ game: latest, redo: [] }).seats.length : 0
    return seats >= 1 && seats <= 20 ? seats : 7
  }, [games])
  const [chosenCount, setCount] = useState<number>()
  const count = chosenCount ?? (players?.length || lastTable)
  // A script's Fabled and Loric are its rules, so they start selected for the board.
  const [bag, setBag] = useState<readonly CharacterId[]>(() => preset ? scriptLoose(listed(preset, locale)) : [])
  const [shows, setShows] = useState<ReadonlyMap<CharacterId, CharacterId>>(new Map())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const opening = useRef(false)
  const text = gameText(store.settings.locale)
  // Back from a script chosen here returns to the list; from one the script sheet named, to that sheet.
  const back = () => { if (script && !preset) { setScript(undefined); setBag([]); setShows(new Map()); setError(false) } else backOrHome(router, locale) }
  // Back on the phone does the same, so the second step returns to the list, not to Home.
  useBackStep(script && !preset ? back : undefined)
  const show = (character: CharacterId, shown: CharacterId | undefined) => setShows(current => {
    const next = new Map(current)
    if (shown) next.set(character, shown)
    else next.delete(character)
    return next
  })
  const choose = (next: Script) => { setScript(next); setBag(scriptLoose(listed(next, locale))) }
  const open = async () => {
    if (!script || opening.current) return
    opening.current = true
    setBusy(true); setError(false)
    try {
      const seats = openingEvents(tableNames(players ?? [], count, n => t('setup.defaultSeat', { n })), again?.kept)
      // The tokens wait in the bag, so the board opens empty on the setup window that deals them.
      const draw = fillBag(bag, listed(script, locale), Math.random, [], chosenTokens(shows))
      const id = await store.create(script, { payloads: [...seats, ...looseEvents(bag)], ...(draw ? { draw } : {}) })
      if (again) {
        // A town shared from the last game goes on to this one: same code, same link, same seats.
        moveHostedTown(again.from, id)
      }
      router.replace({ pathname: '/game/[id]', params: { id, ...(draw ? { setup: '1' } : {}) } })
    } catch { setError(true) } finally { opening.current = false; setBusy(false) }
  }
  if (script) return <Screen title={t('setup.newGame')} onBack={back} backLabel={t('common.back')} surface="paper" scroll={false}>
    <Enter>
      <SetupScriptSheet script={script} count={count} bag={bag} shows={shows} busy={busy} error={error}
        onCount={next => { setCount(next); setBag(trimBag(bag, next)) }} onBag={setBag} onShow={show} onCreate={() => void open()} />
    </Enter>
  </Screen>
  return <Screen surface="village" title={t('setup.scriptStep')} onBack={back} backLabel={t('common.back')}>
    <Enter style={styles.sections}>
      <SectionTitle label={t('scripts.editions')} />
      <View>
        {editions.map((e, index) => <ScriptListRow key={e.id} divided={index > 0} name={text.edition(e.id).name} logo={editionArt[e.id]}
          {...scriptDetails(editionAuthor, t('scripts.charactersCount', { count: scriptCharacterCount(e.id as ScriptId) }))}
          accessibilityLabel={text.edition(e.id).name} onPress={() => choose(e.id as ScriptId)} />)}
      </View>
      <SectionTitle label={t('scripts.yourScripts')} />
      {/* Keep import in the same place as in the library, ahead of any saved scripts. */}
      <Button surface="paper" variant="primary" label={t('scripts.import')} icon="import" onPress={() => router.push({ pathname: '/scripts', params: { import: '1' } })} />
      {store.scripts.length > 0 ? <View>
        {store.scripts.map((saved, index) => <ScriptListRow key={saved.id} divided={index > 0} name={saved.script.name} logo={listedLogo(saved.script)}
          {...scriptDetails(scriptAuthor(saved.script), t('scripts.charactersCount', { count: scriptCharacterCount(saved.script) }))}
          accessibilityLabel={saved.script.name} onPress={() => choose(saved.script)} />)}
      </View> : null}
    </Enter>
  </Screen>
}

const styles = StyleSheet.create({
  // The library's spacing, so the same list reads the same in both places.
  sections: { flex: 0, gap: space.md },
})
