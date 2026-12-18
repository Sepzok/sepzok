/**
 * Drives the home sheet from pointer time. Styles land on the sheet element
 * so the icon grid does not re-render every frame.
 */

import { CHAT_HOLD_MS, type ChatHoldTarget } from './chatHoldGesture.ts'
import {
  HOME_HOLD_CLASS_HOLDING,
  HOME_HOLD_CLASS_SPRING,
  HOME_HOLD_SNAP_ATTR,
  homeHoldVisual,
  paintHomeHoldElement,
  stepHomeHoldSettle,
} from './homeHoldSink.ts'

/** Longest the snap flag may stay: the opened page has entered well before. */
const SNAP_MAX_MS = 1000

type Mode = 'idle' | 'sink' | 'spring' | 'hidden'

let mode: Mode = 'idle'
let glass = 0
let velocity = 0
let origin = 0
let snapTimer: ReturnType<typeof setTimeout> | null = null
let startedAt = 0
let lastNow = 0
let raf = 0
let revealTarget: ChatHoldTarget | null = null
const revealListeners = new Set<() => void>()

function emitReveal(): void {
  for (const listener of revealListeners) listener()
}

export function readHomeHoldRevealTarget(): ChatHoldTarget | null {
  return revealTarget
}

export function subscribeHomeHoldRevealTarget(listener: () => void): () => void {
  revealListeners.add(listener)
  return () => {
    revealListeners.delete(listener)
  }
}

function setReveal(next: ChatHoldTarget | null): void {
  if (next === revealTarget) return
  revealTarget = next
  emitReveal()
}

function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  )
}

function anySheet(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const el = document.querySelector('[data-home-hold-sheet]')
  return el instanceof HTMLElement ? el : null
}

function liveSheet(): HTMLElement | null {
  const el = anySheet()
  if (!el?.parentElement?.classList.contains('is-live')) return null
  return el
}

function stopRaf(): void {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}

function paintLive(
  el: HTMLElement,
  visual: Parameters<typeof paintHomeHoldElement>[1],
  kind: 'track' | 'hidden' | 'rest',
): void {
  paintHomeHoldElement(el, visual, kind)
}

function clearSnap(): void {
  if (snapTimer != null) {
    clearTimeout(snapTimer)
    snapTimer = null
  }
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute(HOME_HOLD_SNAP_ATTR)
  }
}

function frame(now: number): void {
  raf = 0
  if (mode !== 'sink' && mode !== 'spring') return
  const el = liveSheet()
  if (!el) {
    mode = 'idle'
    glass = 0
    velocity = 0
    const leftover = anySheet()
    if (leftover) paintLive(leftover, { glass: 0 }, 'rest')
    return
  }
  const reduced = reducedMotion()
  if (mode === 'sink') {
    const linear = Math.min(1, (now - startedAt) / CHAT_HOLD_MS)
    const visual = homeHoldVisual(linear, reduced, origin)
    glass = visual.glass
    velocity = 0
    paintLive(el, visual, 'track')
    el.classList.add(HOME_HOLD_CLASS_HOLDING)
    el.classList.remove(HOME_HOLD_CLASS_SPRING)
    lastNow = now
    raf = requestAnimationFrame(frame)
    return
  }
  if (reduced) {
    glass = 0
    velocity = 0
    mode = 'idle'
    paintLive(el, { glass: 0 }, 'rest')
    return
  }
  const dt = lastNow ? (now - lastNow) / 1000 : 0.016
  lastNow = now
  const step = stepHomeHoldSettle(glass, velocity, dt)
  glass = step.glass
  velocity = step.velocity
  if (step.settled) {
    mode = 'idle'
    paintLive(el, { glass: 0 }, 'rest')
    return
  }
  paintLive(el, { glass }, 'track')
  el.classList.add(HOME_HOLD_CLASS_SPRING)
  el.classList.remove(HOME_HOLD_CLASS_HOLDING)
  raf = requestAnimationFrame(frame)
}

function ensureFrame(): void {
  if (raf) return
  raf = requestAnimationFrame(frame)
}

export function beginHomeHoldSink(): void {
  const el = liveSheet()
  if (!el) {
    mode = 'idle'
    return
  }
  if (mode === 'hidden') {
    glass = 0
    velocity = 0
  }
  origin = glass
  velocity = 0
  setReveal(null)
  clearSnap()
  startedAt = performance.now()
  lastNow = 0
  mode = 'sink'
  stopRaf()
  ensureFrame()
}

/**
 * Called right before the press opens its page. Pages that enter while the
 * flag is set skip their slide, so the page replaces the sheet in one frame.
 */
export function armHomeHoldSnap(): void {
  if (typeof document === 'undefined') return
  document.documentElement.setAttribute(HOME_HOLD_SNAP_ATTR, '1')
  if (snapTimer != null) clearTimeout(snapTimer)
  snapTimer = setTimeout(clearSnap, SNAP_MAX_MS)
}

/** Finger up or moved away before the sheet arrived. */
export function cancelHomeHoldSink(): void {
  if (mode === 'hidden') return
  clearSnap()
  if (mode === 'spring') return
  if (mode === 'idle' && glass < 0.002) return
  mode = 'spring'
  lastNow = 0
  stopRaf()
  ensureFrame()
}

/** The page the press opens is on its way. Hide the sheet in one step. */
export function commitHomeHoldSink(target: ChatHoldTarget | null): void {
  mode = 'hidden'
  glass = 0
  velocity = 0
  setReveal(target)
  stopRaf()
  const el = liveSheet()
  if (!el) return
  paintLive(el, { glass: 0 }, 'hidden')
}

export function releaseHomeHoldSheet(): void {
  mode = 'idle'
  glass = 0
  velocity = 0
  origin = 0
  clearSnap()
  setReveal(null)
  stopRaf()
  const el = liveSheet() ?? anySheet()
  if (!el) return
  paintLive(el, { glass: 0 }, 'rest')
}

export function readHomeHoldSinkModeForTests(): Mode {
  return mode
}

export function resetHomeHoldSinkForTests(): void {
  releaseHomeHoldSheet()
}
