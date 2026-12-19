import { useContext, useMemo, useState } from 'react'
import { useRouter } from 'expo-router'
import { isEmptySeat } from '../../content'
import { useStore } from '../../store'
import { bluffsOf } from '../../store/bluffs'
import { listed } from '../../store/scriptSheet'
import { Button } from '../../ui/Button'
import { Panel, PanelActionsContext, PanelVisibilityContext } from '../../ui/Panel'
import { BagPicker } from './BagPicker'
import { canDiscover } from './discovery'
import { FirstNightTokens } from './FirstNightTokens'
import { bagContents, dealDraw, dealTaken, drawTurns, nextDrawer, refillBag } from './draw'
import { looseEvents, seatedCharacters } from './setup'

export const SetupPanel = () => {
  const { board, session, settings, t, append, appendAll, deal, setDraw } = useStore()
  const visibility = useContext(PanelVisibilityContext)
  const actions = useContext(PanelActionsContext)
  const router = useRouter()
  const [picking, setPicking] = useState(false)
  const script = board?.script
  const open = (visibility?.open ?? true) || picking
  const roles = useMemo(() => (open && script ? listed(script, settings.locale) : []), [open, script, settings.locale])
  const log = session?.game.log
  const bluffs = useMemo(() => (open && board && log ? bluffsOf(board, log) : []), [open, board, log])
  if (!board) return null
  const empty = board.seats.filter(s => isEmptySeat(s.character))
  const ready = canDiscover(board)
  const live = session?.lookingAt === undefined
  const draw = live ? session?.game.draw : undefined
  // A bag waits until the seats it could fill are gone.
  const bag = draw && drawTurns(board, draw).length > 0 ? draw : undefined
  const started = bag ? nextDrawer(board, bag) !== drawTurns(board, bag)[0] : false
  const { taken, faceDown } = bag ? bagContents(board, bag) : { taken: [], faceDown: [] }
  // A refill leaves the players' own tokens alone, so it fills only the seats that have none.
  const room = empty.length - taken.length
  // A bag filled by an older version can hold a face-down Marionette token, which a new bag never
  // does and a refill would drop. The refill offers only the tokens that take a seat, and saving
  // it puts the Marionette off the ring, where a new bag has it from the start.
  const inBag = faceDown.map(token => token.character)
  const loose = looseEvents(inBag)
  const status = t('setup.assignedCount', { have: board.seats.length - empty.length, of: board.seats.length })
  return <Panel title={t('board.setup')} status={status}
    footer={<Button surface="paper" variant="primary" label={t('setup.startFirstNight')} disabled={!live}
      onPress={() => deal([...(draw ? dealTaken(board, draw, roles) : []), { kind: 'phase', to: 'night', night: 1 }])} />}>
    {/* First, so the players can take their seats on their phones before the tokens go out. */}
    {actions?.shareTown ? <Button surface="paper" icon={actions.sharing ? 'check' : 'share'} label={t('town.share')} onPress={actions.shareTown} /> : null}
    {bag ? <>
      <Button surface="paper" icon="players" label={t(started ? 'setup.drawResume' : 'setup.drawBegin')}
        onPress={() => router.setParams({ draw: 'ready' })} />
      {/* The window steps aside so the Storyteller watches the tokens land. */}
      <Button surface="paper" icon="shuffle" label={t('setup.dealRandom')} onPress={() => {
        deal(dealDraw(board, bag, Math.random, roles))
        visibility?.onClose()
      }} />
    </> : null}
    {room > 0 ? <Button surface="paper" icon="character" label={t('setup.fillBag')} onPress={() => setPicking(true)} /> : null}
    {!bag ? <Button surface="paper" icon="show" label={t('setup.discoveryBegin')} disabled={!ready} explanation={t('setup.discoveryUnavailable')}
      onPress={() => router.setParams({ discovery: 'ready' })} /> : null}
    {/* Once the seats have characters, what the first night wants out before anyone wakes. */}
    {open && empty.length < board.seats.length ? <FirstNightTokens board={board} bluffs={bluffs} locale={settings.locale} live={live} t={t}
      append={append} appendAll={appendAll} onBluffs={actions?.chooseBluffs} /> : null}
    <BagPicker visible={picking} onClose={() => setPicking(false)} script={board.script} count={room}
      selected={seatedCharacters(inBag)}
      onFill={characters => {
        if (loose.length > 0) appendAll(loose)
        setDraw(refillBag(board, bag, characters, roles)); setPicking(false)
      }} />
  </Panel>
}
