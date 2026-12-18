/**
 * Home sheet over the conversation page while a chat-hold is pressing.
 * The sheet never changes size or position. Progress thins it like ice:
 * `glass` runs 0 to 1, fast at first, and the conversation page under it
 * shows through. Commit hides the sheet in one step. Cancel thickens it
 * back with no overshoot.
 */

import type { ChatHoldTarget } from './chatHoldGesture.ts'

/** Glass amount at the end of a reduced-motion press. */
export const HOME_HOLD_REDUCED_GLASS = 0.55
export const HOME_HOLD_CLASS_HOLDING = 'is-holding'
export const HOME_HOLD_CLASS_SPRING = 'is-spring'
export const HOME_HOLD_CLASS_HIDDEN = 'is-hidden'
export const HOME_HOLD_GLASS_VAR = '--home-hold-glass'
/** Set on <html> from the press that opens a page until the page has entered. */
export const HOME_HOLD_SNAP_ATTR = 'data-home-hold-snap'

const SETTLE_OMEGA = 22
const SETTLE_EPSILON = 0.004

export type HomeHoldVisual = {
  /** 0 solid, 1 thinnest. Does not hide the sheet. */
  glass: number
}

export type HomeHoldPaintTarget = {
  style: {
    transition: string
    setProperty: (name: string, value: string) => void
    removeProperty: (name: string) => void
  }
  classList: { add: (token: string) => void; remove: (token: string) => void }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000
}

/** Ease-out cubic: most of the thinning lands early in the press. */
export function homeHoldEase(linear: number): number {
  const t = clamp01(linear)
  const u = 1 - t
  return 1 - u * u * u
}

/** Eased glass while the finger is still down, continuing from `origin`. */
export function homeHoldVisual(
  linear: number,
  reducedMotion: boolean,
  origin = 0,
): HomeHoldVisual {
  const eased = homeHoldEase(linear)
  if (reducedMotion) {
    return { glass: round4(HOME_HOLD_REDUCED_GLASS * eased) }
  }
  const from = clamp01(origin)
  return { glass: round4(from + (1 - from) * eased) }
}

/** Critically damped return to 0. Never passes rest, so the sheet cannot overshoot. */
export function stepHomeHoldSettle(
  glass: number,
  velocity: number,
  dt: number,
): { glass: number; velocity: number; settled: boolean } {
  const step = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.032)
  if (step === 0) return { glass, velocity, settled: false }
  const accel =
    -2 * SETTLE_OMEGA * velocity - SETTLE_OMEGA * SETTLE_OMEGA * glass
  const nextVelocity = velocity + accel * step
  const nextGlass = Math.max(0, glass + nextVelocity * step)
  const settled = nextGlass < SETTLE_EPSILON && Math.abs(nextVelocity) < 0.2
  return {
    glass: settled ? 0 : nextGlass,
    velocity: settled ? 0 : nextVelocity,
    settled,
  }
}

function holdStack(el: HomeHoldPaintTarget): HomeHoldPaintTarget | null {
  const parent = (el as { parentElement?: unknown }).parentElement
  if (!parent || typeof parent !== 'object') return null
  const style = (parent as { style?: HomeHoldPaintTarget['style'] }).style
  if (!style || typeof style.setProperty !== 'function') return null
  return parent as HomeHoldPaintTarget
}

function setHoldGlass(target: HomeHoldPaintTarget | null, value: string | null): void {
  if (!target) return
  if (value == null) target.style.removeProperty(HOME_HOLD_GLASS_VAR)
  else target.style.setProperty(HOME_HOLD_GLASS_VAR, value)
}

export function paintHomeHoldElement(
  el: HomeHoldPaintTarget,
  visual: HomeHoldVisual,
  kind: 'track' | 'hidden' | 'rest',
): void {
  const stack = holdStack(el)
  if (kind === 'rest') {
    el.style.transition = ''
    setHoldGlass(el, null)
    setHoldGlass(stack, null)
    el.classList.remove(HOME_HOLD_CLASS_HOLDING)
    el.classList.remove(HOME_HOLD_CLASS_SPRING)
    el.classList.remove(HOME_HOLD_CLASS_HIDDEN)
    return
  }
  if (kind === 'hidden') {
    el.style.transition = 'none'
    setHoldGlass(el, null)
    // Sheet is hidden; the page under it must stay fully in so wallpaper
    // does not flash through before the opened page covers the home.
    setHoldGlass(stack, '1')
    el.classList.remove(HOME_HOLD_CLASS_HOLDING)
    el.classList.remove(HOME_HOLD_CLASS_SPRING)
    el.classList.add(HOME_HOLD_CLASS_HIDDEN)
    return
  }
  el.style.transition = 'none'
  const glass = visual.glass.toFixed(4)
  setHoldGlass(el, glass)
  setHoldGlass(stack, glass)
  el.classList.remove(HOME_HOLD_CLASS_HIDDEN)
}

/** After commit, the revealed target stays even if the gesture store resets. */
export function homeHoldDisplayedTarget(
  reveal: ChatHoldTarget | null,
  live: ChatHoldTarget | null,
): ChatHoldTarget | null {
  return reveal ?? live
}

/** Root hold opens blank VoiceChat, so the underlay does not mirror a transcript. */
export function homeHoldShowsVoiceTranscript(
  _target: ChatHoldTarget | null,
): boolean {
  return false
}

export function homeHoldUnderlayTitle(
  target: ChatHoldTarget | null,
  appName: string | null | undefined,
  fallback: string,
): string {
  if (!target || target.kind === 'voice') return fallback
  if (target.kind === 'app') {
    const name = appName?.trim()
    return name || fallback
  }
  const title = target.title?.trim()
  return title || fallback
}
