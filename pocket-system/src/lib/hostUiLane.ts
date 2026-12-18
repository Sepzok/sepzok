/**
 * Single gate for host page ops vs background main-thread work.
 * Page chrome (tap / swipe / back) calls begin/end; everything else asks
 * isHostUiHot / runWhenHostIdle. Do not re-derive from view === 'settings'.
 */

import {
  bindHostUiLaneSnapshot,
  noteHostMainTask,
} from './diagnostics/hostMainThread.ts'
import {
  noteHostLoad,
  noteWatchedLaneLoad,
} from './diagnostics/hostLoadTrace.ts'

/** After pointer/gesture ends, stay hot this long so slow page-swipes do not open idle. */
export const HOST_UI_COOLDOWN_MS = 1200

const idleWaiters: Array<() => void> = []
const listeners = new Set<() => void>()

let holdCount = 0
let lastEndAt = 0
let holdStarted = 0
let cooldownTimer: ReturnType<typeof setTimeout> | null = null
let flushRicScheduled = false
let pointerHeld = false
let firstPaintHoldArmed = false
let firstPaintHoldReleased = false
let firstPaintArmedAt = 0
let laneEpoch = 0

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

function wrapNamed(
  fn: () => void,
  kind: 'idle' | 'paint',
  name: string,
  queuedAt: number,
): () => void {
  return () => {
    const waitMs = nowMs() - queuedAt
    const t0 = nowMs()
    try {
      fn()
    } finally {
      const runMs = nowMs() - t0
      noteHostMainTask({
        kind,
        name,
        waitMs,
        runMs,
      })
      if (kind === 'idle' || name.startsWith('first_paint_r')) {
        noteWatchedLaneLoad(name, runMs, kind)
      }
    }
  }
}

export function resetHostUiLane(): void {
  laneEpoch += 1
  holdCount = 0
  lastEndAt = 0
  holdStarted = 0
  pointerHeld = false
  firstPaintHoldArmed = false
  firstPaintHoldReleased = false
  firstPaintArmedAt = 0
  flushRicScheduled = false
  idleWaiters.length = 0
  if (cooldownTimer != null) {
    clearTimeout(cooldownTimer)
    cooldownTimer = null
  }
}

export function beginHostUi(reason: string): void {
  if (holdCount === 0) holdStarted = nowMs()
  holdCount += 1
  notifyLane()
  void reason
}

export function endHostUi(reason: string): void {
  holdCount = Math.max(0, holdCount - 1)
  lastEndAt = Date.now()
  if (holdCount === 0 && holdStarted > 0) {
    noteHostMainTask({
      kind: 'lane',
      name: reason || 'hold',
      runMs: nowMs() - holdStarted,
    })
    holdStarted = 0
  }
  notifyLane()
  scheduleIdleFlush()
}

/** Pair pointerdown/up so a missed up cannot leave the lane stuck. */
export function beginHostUiPointer(): void {
  if (pointerHeld) return
  pointerHeld = true
  beginHostUi('pointer')
}

export function endHostUiPointer(): void {
  if (!pointerHeld) return
  pointerHeld = false
  endHostUi('pointer')
}

/** Brief hold for a tap that has no lasting gesture (tab / navigate / back). */
export function pulseHostUi(reason: string): void {
  beginHostUi(reason)
  endHostUi(reason)
}

export function isHostUiHot(now = Date.now()): boolean {
  if (holdCount > 0) return true
  return lastEndAt > 0 && now - lastEndAt < HOST_UI_COOLDOWN_MS
}

export function subscribeHostUiLane(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function notifyLane(): void {
  for (const fn of listeners) fn()
}

function scheduleIdleFlush(): void {
  if (isHostUiHot()) {
    if (cooldownTimer == null && holdCount === 0) {
      const wait = Math.max(0, HOST_UI_COOLDOWN_MS - (Date.now() - lastEndAt))
      cooldownTimer = setTimeout(() => {
        cooldownTimer = null
        scheduleFlushSoon()
      }, wait || HOST_UI_COOLDOWN_MS)
    }
    return
  }
  scheduleFlushSoon()
}

function scheduleFlushSoon(): void {
  if (flushRicScheduled) return
  flushRicScheduled = true
  const epoch = laneEpoch
  const run = () => {
    flushRicScheduled = false
    if (epoch !== laneEpoch) return
    flushIdle()
  }
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(run)
    return
  }
  setTimeout(run, 0)
}

function flushIdle(): void {
  if (isHostUiHot()) {
    scheduleIdleFlush()
    return
  }
  const next = idleWaiters.shift()
  if (!next) return
  try {
    next()
  } finally {
    // One waiter per tick — do not drain the whole queue in one turn.
    // A throwing waiter must still hand the tick to the rest of the queue.
    if (idleWaiters.length > 0) scheduleFlushSoon()
  }
}

/** Yield to idle. Queues while hot; one waiter per idle/tick after cool. */
export function runWhenHostIdle(fn: () => void, name = 'idle'): void {
  idleWaiters.push(wrapNamed(fn, 'idle', name, nowMs()))
  scheduleIdleFlush()
}

/** Next frame — for mounting heavy settings/run bodies after chrome paints. */
export function afterHostPaint(fn: () => void, name = 'paint'): void {
  const epoch = laneEpoch
  const run = wrapNamed(fn, 'paint', name, nowMs())
  const gated = () => {
    if (epoch !== laneEpoch) return
    run()
  }
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => gated())
    return
  }
  setTimeout(gated, 0)
}

/**
 * Cold start has no pointer hold. Keep the lane hot until chrome is up
 * and two paints have landed — not just the boot skeleton.
 */
export function armHostFirstPaintHold(): void {
  if (firstPaintHoldArmed) return
  firstPaintHoldArmed = true
  firstPaintArmedAt = nowMs()
  beginHostUi('first_paint')
  noteHostMainTask({ kind: 'boot', name: 'first_paint_arm' })
}

export function isHostFirstPaintPending(): boolean {
  return firstPaintHoldArmed && !firstPaintHoldReleased
}

export function releaseHostFirstPaintHold(): void {
  if (!firstPaintHoldArmed || firstPaintHoldReleased) return
  firstPaintHoldReleased = true
  const armedMs = firstPaintArmedAt > 0 ? nowMs() - firstPaintArmedAt : 0
  noteHostMainTask({
    kind: 'boot',
    name: 'first_paint_release',
    waitMs: armedMs,
  })
  noteHostLoad('first_paint_release', armedMs)
  notifyLane()
  afterHostPaint(() => {
    afterHostPaint(() => {
      endHostUi('first_paint')
    }, 'first_paint_r2')
  }, 'first_paint_r1')
}

/** Resolve once the lane is cold. First-run TTS and boot scans wait here. */
export function whenHostIdle(): Promise<void> {
  return new Promise((resolve) => {
    runWhenHostIdle(resolve, 'when_idle')
  })
}

/** After the next paint, then only when the lane is cold. */
export function afterHostPaintIdle(fn: () => void, name = 'paint_idle'): void {
  afterHostPaint(() => runWhenHostIdle(fn, name), `${name}_raf`)
}

export function hostUiLaneSnapshot(): Record<string, number> {
  return {
    hot: isHostUiHot() ? 1 : 0,
    hold: holdCount,
    pointer: pointerHeld ? 1 : 0,
    firstPaint: firstPaintHoldArmed && !firstPaintHoldReleased ? 1 : 0,
    idle: idleWaiters.length,
  }
}

bindHostUiLaneSnapshot(hostUiLaneSnapshot)

export function installHostUiPointerLane(): () => void {
  if (typeof window === 'undefined') return () => {}
  const onDown = () => beginHostUiPointer()
  const onUp = () => endHostUiPointer()
  window.addEventListener('pointerdown', onDown, true)
  window.addEventListener('pointerup', onUp, true)
  window.addEventListener('pointercancel', onUp, true)
  return () => {
    window.removeEventListener('pointerdown', onDown, true)
    window.removeEventListener('pointerup', onUp, true)
    window.removeEventListener('pointercancel', onUp, true)
    endHostUiPointer()
  }
}
