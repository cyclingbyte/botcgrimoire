// Back, a phone's button or gesture, steps back one level before it leaves the page, as the
// page's own back arrow and Escape do. Two kinds of level hold it:
// - A layer, such as the board's card, a window, a drawer or a seat's menu, closes as Escape
//   closes it, so its own Escape handling decides what closes.
// - A step, a page drawn within its route without an address of its own, such as a script open
//   over the library or New game's second step, goes where its back arrow goes.
// Browsers with a CloseWatcher (Chrome and Firefox, Android included) hand Back to the newest
// watcher instead of going back in the history, so one watcher stands while any level is open,
// and its close acts on the newest level. Escape on a keyboard also closes a watcher: a layer has
// already heard that key, and a step keeps to its arrow, so that close does nothing more.
// Safari has no CloseWatcher, and no Back button either.
import { useEffect, useLayoutEffect, useRef } from 'react'

interface Watcher {
  onclose: ((event: Event) => void) | null
  destroy(): void
}
type WatcherClass = new () => Watcher

const watcherClass = (): WatcherClass | undefined =>
  (globalThis as { CloseWatcher?: WatcherClass }).CloseWatcher

// The levels in the order they opened, the newest last. A layer has no `back`: Back plays Escape.
interface Level { readonly back?: () => void }
const levels: Level[] = []
let watcher: Watcher | undefined
let keyboardEscape = false
let listening = false

// The close a real Escape key raises comes in the same task as its keydown.
const noteEscape = (event: KeyboardEvent) => {
  if (!event.isTrusted || event.key !== 'Escape') return
  keyboardEscape = true
  setTimeout(() => { keyboardEscape = false }, 0)
}

// Layers listen for Escape on keydown, a react-native-web Modal on keyup, so Back plays both.
const playEscape = () => {
  for (const type of ['keydown', 'keyup'] as const) {
    document.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
  }
}

// Acts on the newest level, or answers that none is open.
export const pressBack = (): boolean => {
  const newest = levels.at(-1)
  if (!newest) return false
  if (newest.back) newest.back()
  else playEscape()
  return true
}

// Closes every window, menu and card, one after another as each leaves, such as when a link
// takes the app to another page. A step under them stays as it is. The bound only stops a
// window that will not close from keeping this at it.
export const closeLayers = (tries = 8) => {
  if (tries === 0 || !levels.some(level => !level.back)) return
  playEscape()
  setTimeout(() => closeLayers(tries - 1), 50)
}

const arm = () => {
  const Watcher = watcherClass()
  if (watcher || levels.length === 0 || !Watcher) return
  if (!listening) {
    listening = true
    globalThis.addEventListener?.('keydown', noteEscape, true)
  }
  const current = new Watcher()
  watcher = current
  current.onclose = () => {
    if (watcher === current) watcher = undefined
    if (!keyboardEscape) pressBack()
    // A level can stay open under the one that closed: stand again once the close has rendered.
    setTimeout(arm, 0)
  }
}

const hold = (level: Level) => {
  levels.push(level)
  arm()
  return () => {
    const at = levels.indexOf(level)
    if (at >= 0) levels.splice(at, 1)
    if (levels.length > 0 || !watcher) return
    watcher.destroy()
    watcher = undefined
  }
}

// Holds Back for a layer for as long as `open` is true, wherever the layer is: the layers under
// a window keep Back when the window closes.
export const useBackCloses = (open: boolean) => {
  useEffect(() => (open ? hold({}) : undefined), [open])
}

// Holds Back for a step while `back` is given: Back calls the newest `back`, as the step's own
// back arrow would. A step that must not be left by Back, where a player may hold the device,
// gives one that does nothing. A step takes its place before the layers that open with it, as
// the catalogue that opens with a new script: layout effects run before any plain effect.
export const useBackStep = (back: (() => void) | undefined) => {
  const latest = useRef(back)
  useEffect(() => { latest.current = back })
  const on = back !== undefined
  useLayoutEffect(() => (on ? hold({ back: () => latest.current?.() }) : undefined), [on])
}
