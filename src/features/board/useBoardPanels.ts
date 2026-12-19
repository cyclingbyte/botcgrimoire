import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { SeatId } from '../../engine'
import type { useBoardInteraction } from '../../ui/BoardInteraction'
import { layerAbove } from '../../ui/focus'
import type { ReferenceTab } from './ReferenceRail'
import type { useBoard } from './useBoard'

const none: readonly SeatId[] = []

export const useBoardPanels = (b: ReturnType<typeof useBoard>, interaction: ReturnType<typeof useBoardInteraction>, openSetup: boolean) => {
  const [referenceTab, setReferenceTab] = useState<ReferenceTab | null>(null)
  const [phaseOpen, setPhaseOpen] = useState(openSetup)
  const closePhase = useCallback(() => setPhaseOpen(false), [])
  const lastReferenceTab = useRef<ReferenceTab>('characters')
  useEffect(() => { if (referenceTab) lastReferenceTab.current = referenceTab }, [referenceTab])
  const openReference = useCallback(() => { setReferenceTab(lastReferenceTab.current); setPhaseOpen(false) }, [])
  const closeReference = useCallback(() => setReferenceTab(null), [])
  const changeReference = useCallback((tab: ReferenceTab | null) => { setReferenceTab(tab); setPhaseOpen(false) }, [])
  const [hovered, setHovered] = useState<readonly SeatId[]>(none)
  const [located, setLocated] = useState<readonly SeatId[]>(none)
  const locator = useMemo(() => ({
    preview: (ids: readonly SeatId[]) => {
      setHovered(previous => {
        if (ids.length === 0) return previous.length === 0 ? previous : none
        if (previous.length === ids.length && previous.every((id, index) => id === ids[index])) return previous
        return ids
      })
    },
    find: (id: SeatId) => {
      setReferenceTab(null)
      setLocated([id])
    },
  }), [])
  if (hovered.length && (!referenceTab || referenceTab === 'characters')) setHovered(none)
  useEffect(() => {
    const id = located[0]
    if (!id) return
    // On a very crowded board the token can be beyond the visible part of the ring.
    const token = document.querySelector<HTMLElement>(`[data-seat-context-target="${CSS.escape(id)}"] [role="button"]`)
    token?.focus({ preventScroll: true })
    token?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const wake = setTimeout(() => setLocated(none), 2000)
    return () => clearTimeout(wake)
  }, [located])
  const [arranging, setArranging] = useState(false)
  // A seat picked up by a tap while arranging, waiting for the tap that says where it goes.
  const [chosenSeat, setChosenSeat] = useState<SeatId | undefined>(undefined)
  if (!arranging && chosenSeat !== undefined) setChosenSeat(undefined)
  // Picked up from its menu to swap characters, so the next tap trades tokens and moves no one.
  const [trading, setTrading] = useState(false)
  if (chosenSeat === undefined && trading) setTrading(false)
  const trade = useCallback((seat: SeatId) => { setTrading(true); setChosenSeat(seat) }, [])
  const choosingSeats = !!interaction.pick || !!interaction.seatAction
  const { pick, cancelRequest } = interaction
  const hasCenterPanel = !!interaction.centerPanel
  const [hadCenterPanel, setHadCenterPanel] = useState(hasCenterPanel)
  if (hadCenterPanel !== hasCenterPanel) {
    setHadCenterPanel(hasCenterPanel)
    if (hasCenterPanel) { setReferenceTab(null); setPhaseOpen(false) }
  }
  const phase = b.board?.clock.phase
  const nightNumber = b.board?.clock.night
  const phaseKey = b.lookingBack ? undefined : `${phase}:${nightNumber}`
  const [referencePhase, setReferencePhase] = useState(phaseKey)
  if (referencePhase !== phaseKey) {
    // Open the matching reference once when a new night begins.
    setReferencePhase(phaseKey)
    setLocated(none)
    if (phase === 'night' && !b.lookingBack) {
      setReferenceTab(nightNumber === 1 ? 'first' : 'other')
      setPhaseOpen(false)
    }
  }
  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (layerAbove()) return
      if (pick) {
        cancelRequest()
        return
      }
      setReferenceTab(null)
      if (!choosingSeats) setPhaseOpen(false)
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [choosingSeats, pick, cancelRequest])
  // Ctrl or Cmd with Z undoes. In a field the keys keep to its text, and under a window they do
  // nothing, so an edit never changes behind what is being read.
  const { undo } = b
  useEffect(() => {
    if (!undo) return
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'z') return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      if (layerAbove()) return
      event.preventDefault()
      undo()
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  }, [undo])
  // A pick on the ring, such as a nomination's nominee, ends on a click off the seats, so a touch
  // screen with no Escape can always let it go.
  useEffect(() => {
    if (!pick) return
    const cancelOutside = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-seat-context-target]')) return
      cancelRequest()
    }
    document.addEventListener('click', cancelOutside, true)
    return () => document.removeEventListener('click', cancelOutside, true)
  }, [pick, cancelRequest])
  // Arranging the seats ends only on Done, in the toolbar's corner, or Escape: a tap on the velvet
  // or anything else off the seats leaves it open, so a stray touch never ends it mid-arrangement.
  // A tap off the seats still puts down a seat that a tap picked up, as Escape does first, since a
  // touch screen has no Escape. Escape also closes a seat's menu before it ends anything.
  const picked = chosenSeat !== undefined
  useEffect(() => {
    if (!arranging) return
    const menuOpen = () => document.querySelector('[data-seat-menu], [role="alertdialog"]') !== null
    const putDownOutside = (event: MouseEvent) => {
      if (!picked) return
      // Keep the seat in hand through a press on the arrangement's own controls, a gap or a seat,
      // which say where it goes, and behind a seat's menu or the question its Remove asks.
      if (event.target instanceof Element && event.target.closest('[id^="seat-insertion-"], #ring-turn, #arrange-tools, [data-seat-context-target], [data-seat-menu], [aria-modal="true"], [role="dialog"], [role="alertdialog"]')) return
      if (!menuOpen()) setChosenSeat(undefined)
    }
    // A dragged seat hears Escape first and goes back where it was.
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !menuOpen()) {
        if (picked) setChosenSeat(undefined)
        else setArranging(false)
      }
    }
    document.addEventListener('click', putDownOutside, true)
    document.addEventListener('keydown', cancelOnEscape)
    return () => {
      document.removeEventListener('click', putDownOutside, true)
      document.removeEventListener('keydown', cancelOnEscape)
    }
  }, [arranging, picked])

  // One mode places new seats, turns the ring and moves single seats to where the players sat
  // down, after the draw or later, so the table can be laid out in one pass.
  const toggleArrange = useCallback(() => {
    setArranging(!arranging)
    if (!arranging) {
      cancelRequest()
      setPhaseOpen(false)
    }
  }, [arranging, cancelRequest])
  const stopArranging = useCallback(() => setArranging(false), [])

  return { phaseOpen, setPhaseOpen, closePhase, referenceTab, setReferenceTab, openReference, closeReference,
    locator, referenceSeats: referenceTab ? hovered : located,
    changeReference, arranging, toggleArrange, stopArranging, chosenSeat, setChosenSeat, trading, trade }
}
