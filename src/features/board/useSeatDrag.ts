import { useEffect, useMemo, useRef } from 'react'
import type { ViewInstance } from 'react-native'

import type { SeatId } from '../../engine'
import { domElement } from '../../ui/focus'
import { useReducedMotion } from '../../ui/motion'
import { reminderSize } from '../../ui/reminderStack'
import { ring, seatMetrics, tokenSize } from '../../ui/theme'
import { settle } from './freeLayout'
import type { Point } from './freeLayout'
import { seatPositions } from './ring'
import { gapMarkerSize } from './ringLayout'
import { insertionMoves } from './seat'
import { useBoardDrag } from './useBoardDrag'
import type { SeatRingProps } from './SeatRing'

// Where a lifted seat counts as over a seat or a gap, in token sizes from its centre. The nearer
// one, measured against its own reach, wins, so a crowded ring still leaves room for each gap.
const seatReach = 0.6
const gapReach = 0.4
// The smallest a gap marker shrinks to on a crowded ring, still a target a finger can find.
const leastMarker = 20
// How far the seats either side of an aimed gap step apart, in token sizes.
const parting = 0.14
// A lifted seat over open velvet stays there when let go.
const velvet = 'velvet'
// Until the finger has come this far from the press, in token sizes, letting go puts a seat back,
// whatever it is over: on touch the seat is drawn above the finger, so a long press let go in
// place would otherwise move it up, and a slip of the mouse would lay the board out.
const homeReach = 0.3
type DropTarget = SeatId | number | typeof velvet

export interface Landing {
  readonly seat: SeatId
  readonly x: number
  readonly y: number
}

export const useSeatDrag = (
  props: SeatRingProps, enabled: boolean, closeMenu: () => void,
) => {
  const { geometry, seats, free, obstacles = [], chosenSeat, onMoveSeat, onPlaceSeat, onMoveReminder,
    onAddReminder, onChooseSeat, onGap, onArrangeDone, onReveal, unrevealed = [] } = props
  const { size, band, positions } = geometry
  const bandView = useRef<ViewInstance>(null)
  const chipSize = reminderSize(size)
  const canDrag = !!onMoveReminder && enabled
  const arranging = !!onMoveSeat && enabled
  const canHold = !!onAddReminder && enabled && !onGap && !onArrangeDone
  const reduced = useReducedMotion()
  const indexOf = (id: SeatId | undefined) => seats.findIndex(seat => seat.id === id)
  // Odd positions in a double-sized ring fall between the existing seats: gap n is before seat n,
  // and the last one sits between the last seat and the first. A marker stays halfway between its
  // seats and shrinks where its full size would cover a token.
  // On a laid-out board a gap sits halfway between its two seats wherever they are.
  const gapPoints = useMemo(() => !onArrangeDone ? []
    : (seats.length === 0 ? seatPositions(band, geometry.rx, geometry.ry, 1).map(at => ({ at, position: 0 }))
      : free && seats.length > 1 ? positions.slice(0, seats.length).map((at, i) => {
        const next = positions[(i + 1) % seats.length]!
        return { at: { x: (at.x + next.x) / 2, y: (at.y + next.y) / 2 }, position: i + 1 }
      })
      : seatPositions(band, geometry.rx, geometry.ry, seats.length * 2).flatMap((at, i) => i % 2 === 1 ? [{ at, position: (i + 1) / 2 }] : []))
      .map(({ at, position }) => ({ at, position, size: gapMarkerSize(at, geometry, tokenSize.corner, ring.gap + ring.width, leastMarker) })),
  [onArrangeDone, seats.length, band, geometry, free, positions])
  // A spot for a seat near `at`, clear of every other seat and the corner controls.
  const clearSpot = (at: Point, moving: SeatId | undefined) =>
    settle(at, positions.filter((_, i) => seats[i] && seats[i].id !== moving), band, size, seatMetrics, obstacles)
  const opensGap = (seat: SeatId, gap: number) => insertionMoves(seats.length, indexOf(seat), gap)
  // Where a seat moved or added into a gap would sit clear of the rest.
  const gapSpot = (position: number, moving: SeatId | undefined) => {
    const gap = gapPoints.find(g => g.position === position)
    return gap ? clearSpot(gap.at, moving) : undefined
  }
  // Where a dropped seat was let go, so it lands from there rather than from its old place.
  const landing = useRef<Landing | undefined>(undefined)
  // Cached once per drag lift so pointermove never forces synchronous layout reflow.
  const bandRect = useRef<DOMRect | undefined>(undefined)
  const { lifted, root, ghost, handlers: dragHandlers } = useBoardDrag<DropTarget>(pressed => {
    const seat = pressed.closest('[data-seat-context-target]')?.getAttribute('data-seat-context-target') as SeatId | null | undefined
    if (!seat) return undefined
    if (arranging) return { seat }
    const chip = canDrag ? pressed.closest('[data-chip]')?.getAttribute('data-chip') : undefined
    if (chip) return { seat, chip }
    // A seat still to be shown to the spectators takes a tap for that instead of its menu.
    const holds = canHold && !!pressed.closest('[data-seat-disc]') && !(onReveal && unrevealed.includes(seat))
    return holds ? { seat, hold: true } : undefined
  }, (clientX, clientY, touch, grab, travel) => {
    const origin = bandRect.current ?? domElement(bandView.current)?.getBoundingClientRect()
    const x = clientX - (origin?.left ?? 0)
    // On touch the piece rides above the finger, so the finger never hides it or its target.
    const y = clientY - (origin?.top ?? 0) - (touch ? grab.chip === undefined ? size * seatReach : chipSize : 0)
    let target: DropTarget | undefined
    if (grab.chip === undefined && travel < size * homeReach) return { x, y }
    let best = 1
    const consider = (to: DropTarget, at: { readonly x: number; readonly y: number } | undefined, reach: number) => {
      const score = at ? Math.hypot(at.x - x, at.y - y) / (size * reach) : Infinity
      if (score <= best) { best = score; target = to }
    }
    seats.forEach((s, i) => { if (s.id !== grab.seat) consider(s.id, positions[i], seatReach) })
    if (grab.chip === undefined) for (const gap of gapPoints) if (opensGap(grab.seat, gap.position)) consider(gap.position, gap.at, gapReach)
    // Anywhere else on the board a seat stays where it is let go; off the board it goes back.
    if (target === undefined && grab.chip === undefined && onPlaceSeat && x >= 0 && y >= 0 && x <= band.width && y <= band.height) target = velvet
    return { x, y, ...(target !== undefined ? { target } : {}) }
  }, (grab, to, at) => {
    bandRect.current = undefined
    if (grab.chip === undefined) {
      landing.current = { seat: grab.seat, x: at.x, y: at.y }
      if (to === velvet) onPlaceSeat?.(grab.seat, clearSpot(at, grab.seat))
      else if (typeof to === 'number') onMoveSeat?.(grab.seat, to, gapSpot(to, grab.seat))
      else onMoveSeat?.(grab.seat, to)
      return
    }
    const placedBy = seats.find(s => s.id === grab.seat)?.chips.find(c => c.key === grab.chip)?.placedBy
    if (placedBy !== undefined && typeof to === 'string' && to !== velvet) onMoveReminder?.(placedBy, to)
  }, canDrag || arranging || canHold, () => {
    bandRect.current = domElement(bandView.current)?.getBoundingClientRect()
  }, grab => {
    closeMenu()
    onAddReminder?.(grab.seat)
  })
  useEffect(() => { if (!lifted) bandRect.current = undefined }, [lifted])
  const liftedSeat = lifted && lifted.grab.chip === undefined ? lifted.grab.seat : undefined
  // A seat lifted by a drag takes over from one picked up by a tap.
  useEffect(() => {
    if (liftedSeat === undefined) return
    landing.current = undefined
    onChooseSeat?.(undefined)
  }, [liftedSeat, onChooseSeat])
  const mover = seats.find(seat => seat.id === (liftedSeat ?? (arranging ? chosenSeat : undefined)))
  const moverIndex = indexOf(mover?.id)
  const aimedGap = liftedSeat !== undefined && typeof lifted?.target === 'number' ? gapPoints.find(gap => gap.position === lifted.target) : undefined
  // The seats either side of an aimed gap step apart, so the place the seat will take opens up.
  const partingOf = (i: number) => {
    const at = positions[i]
    if (!aimedGap || reduced || !at || (i !== aimedGap.position - 1 && i !== aimedGap.position % seats.length)) return undefined
    const dx = at.x - aimedGap.at.x
    const dy = at.y - aimedGap.at.y
    const k = size * parting / Math.max(1, Math.hypot(dx, dy))
    return `translate(${Math.round(dx * k)}px, ${Math.round(dy * k)}px)`
  }
  return { lifted, root, ghost, dragHandlers, bandView, landing, chipSize, canDrag, arranging, liftedSeat,
    gapPoints, opensGap, gapSpot, mover, moverIndex, aimedGap, partingOf }
}
