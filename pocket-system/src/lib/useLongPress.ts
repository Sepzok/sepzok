import { useEffect, useRef } from 'react'
import { eatFollowingClick } from './eatFollowingClick.ts'

const DEFAULT_MS = 500

/**
 * Any intentional travel kills long-press for this press.
 * Must stay below page-axis lock (16).
 */
export const LONG_PRESS_CANCEL_SLOP_PX = 3

/**
 * Sub-slop travel still means the finger is not still. Touch/pen: cancel the
 * press. Mouse: restart the 500ms clock so tiny jitter cannot open the menu.
 */
export const LONG_PRESS_STILLNESS_RESET_PX = 1

/**
 * Touch move events can lag (main-thread jank / former pan-y axis settle).
 * If no move arrived by the first deadline, wait this long for them before
 * treating the press as a real long-press.
 */
export const LONG_PRESS_TOUCH_MOVE_GRACE_MS = 280

type PressEvent = {
  preventDefault?: () => void
  currentTarget?: EventTarget | null
  clientX?: number
  clientY?: number
  pointerId?: number
  pointerType?: string
}

/**
 * Active touch count from the document stream. Pointerup can lag behind
 * touchend under WebView jank; a timer must not open the menu after the
 * finger already left.
 */
let activeTouchCount = 0
let touchStreamWatching = false

function syncActiveTouchCount(event: TouchEvent) {
  activeTouchCount = event.touches?.length ?? 0
}

function ensureTouchStreamWatch() {
  if (typeof window === 'undefined' || touchStreamWatching) return
  touchStreamWatching = true
  const opts: AddEventListenerOptions = { capture: true, passive: true }
  window.addEventListener('touchstart', syncActiveTouchCount, opts)
  window.addEventListener('touchmove', syncActiveTouchCount, opts)
  window.addEventListener('touchend', syncActiveTouchCount, opts)
  window.addEventListener('touchcancel', syncActiveTouchCount, opts)
}

// Install as soon as the module loads so the first touchstart is not missed
// (pointerdown used to attach the watch too late).
ensureTouchStreamWatch()

/** Pointerdown can beat the first touchstart delivery; keep contact truthful. */
export function noteTouchPointerDownContact(): void {
  if (activeTouchCount < 1) activeTouchCount = 1
}

function clearAssumedTouchContact(): void {
  if (activeTouchCount > 0) activeTouchCount = 0
}

/** Test helper — not used by product code. */
export function resetActiveTouchCountForTests(count = 0): void {
  activeTouchCount = count
}

export function getActiveTouchCountForTests(): number {
  return activeTouchCount
}

export function hasActiveTouchContact(): boolean {
  return activeTouchCount > 0
}

/**
 * A swipe often gets a trusted `pointercancel`, then the same finger is
 * delivered again as `pointerdown` while still down. That second half must
 * not arm a fresh 500ms long-press.
 *
 * Clear ONLY on pointerup — a capture/synthetic pointercancel while the
 * finger is still down must not un-bury the id (that was re-arming menus).
 */
const interruptedPointerIds = new Set<number>()
const interruptWatchById = new Map<number, () => void>()

function clearInterruptedPointer(pointerId: number) {
  interruptedPointerIds.delete(pointerId)
  const stop = interruptWatchById.get(pointerId)
  if (!stop) return
  interruptWatchById.delete(pointerId)
  stop()
}

/** Module-level so a remounted icon still sees the interrupted finger. */
export function markLongPressPointerInterrupted(pointerId: number): void {
  if (typeof window === 'undefined') {
    interruptedPointerIds.add(pointerId)
    return
  }
  interruptedPointerIds.add(pointerId)
  if (interruptWatchById.has(pointerId)) return
  const onUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return
    clearInterruptedPointer(pointerId)
  }
  // Leak guard if a touch ends without pointerup.
  const leak = window.setTimeout(() => {
    clearInterruptedPointer(pointerId)
  }, 10_000)
  window.addEventListener('pointerup', onUp, true)
  interruptWatchById.set(pointerId, () => {
    window.clearTimeout(leak)
    window.removeEventListener('pointerup', onUp, true)
  })
}

export function isLongPressPointerInterrupted(pointerId: number): boolean {
  return interruptedPointerIds.has(pointerId)
}

/** Test helper — not used by product code. */
export function resetLongPressInterruptedPointersForTests(): void {
  for (const pointerId of [...interruptWatchById.keys()]) {
    clearInterruptedPointer(pointerId)
  }
  interruptedPointerIds.clear()
}

export function shouldArmLongPress(input: {
  enabled: boolean
  pointerId?: number
}): boolean {
  if (!input.enabled) return false
  if (
    typeof input.pointerId === 'number' &&
    isLongPressPointerInterrupted(input.pointerId)
  ) {
    return false
  }
  return true
}

/**
 * Touch/pen long-press is only the stillness timer. Browser `contextmenu`
 * after a swipe cancel is not a user long-press.
 */
export function shouldOpenLongPressContextMenu(input: {
  enabled: boolean
  suppressMenu: boolean
  pointerType: string
}): boolean {
  if (!input.enabled || input.suppressMenu) return false
  if (input.pointerType === 'touch' || input.pointerType === 'pen') return false
  return true
}

/**
 * Touch end also emits pointerleave. Only a finger that is still down and has
 * left the control is a swipe.
 */
export function shouldCancelLongPressOnLeave(input: {
  pointerType: string
  released: boolean
}): boolean {
  if (input.released) return false
  return input.pointerType === 'touch' || input.pointerType === 'pen'
}

/**
 * A still finger whose control moved (manage chrome) must not count as a slide.
 * Real travel still revokes through the window pointermove watcher.
 */
export function shouldRevokeLongPressOnLeave(input: {
  fired: boolean
  maxTravelPx: number
  slopPx?: number
}): boolean {
  if (!input.fired) return true
  return input.maxTravelPx >= (input.slopPx ?? LONG_PRESS_CANCEL_SLOP_PX)
}

/** Whether the delay may open the menu right now (vs wait for late moves). */
export function shouldFireLongPressNow(input: {
  suppressMenu: boolean
  cancelled: boolean
  released: boolean
  interrupted: boolean
  maxTravelPx: number
  sawMove: boolean
  pointerType: string
  graceUsed: boolean
  /** False when touchend already ran but pointerup has not. */
  touchContactActive?: boolean
}): 'fire' | 'wait-grace' | 'block' {
  if (
    input.suppressMenu ||
    input.cancelled ||
    input.released ||
    input.interrupted
  ) {
    return 'block'
  }
  if (input.maxTravelPx >= LONG_PRESS_CANCEL_SLOP_PX) return 'block'
  const touch = input.pointerType === 'touch'
  const tip = touch || input.pointerType === 'pen'
  // Finger already left (touchend beat pointerup) — never open from a stale timer.
  if (touch && input.touchContactActive === false) return 'block'
  // Any intentional travel under cancel-slop still means this was not a hold.
  if (tip && input.maxTravelPx >= LONG_PRESS_STILLNESS_RESET_PX) {
    return 'block'
  }
  if (tip && !input.sawMove && !input.graceUsed) return 'wait-grace'
  // After grace with no move: only fire while the touch stream still shows
  // a finger down. Missing contact ⇒ events are late or the swipe already
  // ended — do not open the menu.
  if (touch && !input.sawMove && input.graceUsed && !input.touchContactActive) {
    return 'block'
  }
  return 'fire'
}

type LongPressHandlers = {
  consume: () => boolean
  onContextMenu: (event: PressEvent) => void
  onPointerDown: (event?: PressEvent) => void
  onPointerMove: (event: PressEvent) => void
  onPointerUp: (event?: PressEvent) => void
  onPointerLeave: () => void
  onPointerCancel: (event?: PressEvent) => void
}

function eatPressFollowup(event?: PressEvent) {
  const target = event?.currentTarget
  eatFollowingClick(
    undefined,
    target && 'addEventListener' in target ? target : window,
  )
}

export function shouldCancelLongPressByMove(
  dx: number,
  dy: number,
  slopPx = LONG_PRESS_CANCEL_SLOP_PX,
): boolean {
  return Math.hypot(dx, dy) >= slopPx
}

export type UseLongPressOptions = {
  delayMs?: number
  onRevoke?: () => void
}

/** 500ms still press; mouse right-click. Touch never opens via contextmenu. */
export function useLongPress(
  enabled: boolean,
  onLongPress: () => void,
  options: UseLongPressOptions = {},
): LongPressHandlers {
  const delayMs = options.delayMs ?? DEFAULT_MS
  const onRevoke = options.onRevoke
  const timer = useRef<number | null>(null)
  const fired = useRef(false)
  const cancelled = useRef(false)
  /** Stays set until the next armed press. Click consume must not clear it. */
  const suppressMenu = useRef(false)
  const released = useRef(true)
  const pointerType = useRef('')
  const pointerId = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const maxTravel = useRef(0)
  const sawMove = useRef(false)
  const graceUsed = useRef(false)
  const detachWindow = useRef<(() => void) | null>(null)
  const callback = useRef(onLongPress)
  callback.current = onLongPress
  const revoke = useRef(onRevoke)
  revoke.current = onRevoke

  const clearTimer = () => {
    if (timer.current != null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
  }

  const stopWindowWatch = () => {
    detachWindow.current?.()
    detachWindow.current = null
  }

  useEffect(() => () => stopWindowWatch(), [])

  const interruptActivePointer = () => {
    const id = pointerId.current
    if (typeof id === 'number') markLongPressPointerInterrupted(id)
  }

  const tryFire = () => {
    const interrupted =
      typeof pointerId.current === 'number' &&
      isLongPressPointerInterrupted(pointerId.current)
    const decision = shouldFireLongPressNow({
      suppressMenu: suppressMenu.current,
      cancelled: cancelled.current,
      released: released.current,
      interrupted,
      maxTravelPx: maxTravel.current,
      sawMove: sawMove.current,
      pointerType: pointerType.current,
      graceUsed: graceUsed.current,
      touchContactActive: hasActiveTouchContact(),
    })
    if (decision === 'block') return
    if (decision === 'wait-grace') {
      graceUsed.current = true
      timer.current = window.setTimeout(() => {
        timer.current = null
        tryFire()
      }, LONG_PRESS_TOUCH_MOVE_GRACE_MS)
      return
    }
    fired.current = true
    callback.current()
  }

  const armTimer = () => {
    clearTimer()
    timer.current = window.setTimeout(() => {
      timer.current = null
      tryFire()
    }, delayMs)
  }

  const cancelByMove = (event?: PressEvent) => {
    clearTimer()
    suppressMenu.current = true
    interruptActivePointer()
    if (cancelled.current) return
    cancelled.current = true
    eatPressFollowup(event)
    if (fired.current) revoke.current?.()
  }

  const noteMove = (x: number, y: number, event?: PressEvent) => {
    if (!enabled || cancelled.current || suppressMenu.current || !start.current) {
      return
    }
    sawMove.current = true
    const dx = x - start.current.x
    const dy = y - start.current.y
    const travel = Math.hypot(dx, dy)
    if (travel > maxTravel.current) maxTravel.current = travel
    if (shouldCancelLongPressByMove(dx, dy)) {
      cancelByMove(event)
      return
    }
    const tip =
      pointerType.current === 'touch' || pointerType.current === 'pen'
    // Touch/pen: any intentional travel ends long-press for this press.
    // (Mouse keeps the stillness-reset clock so tiny jitter can still open.)
    if (tip && travel >= LONG_PRESS_STILLNESS_RESET_PX) {
      cancelByMove(event)
      return
    }
    if (travel >= LONG_PRESS_STILLNESS_RESET_PX) {
      armTimer()
    }
  }

  const watchPointer = (id: number) => {
    stopWindowWatch()
    ensureTouchStreamWatch()
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== id) return
      if (!start.current) {
        start.current = { x: event.clientX, y: event.clientY }
        return
      }
      noteMove(event.clientX, event.clientY)
    }
    const onTouchMove = (event: TouchEvent) => {
      syncActiveTouchCount(event)
      const touch = event.changedTouches[0] ?? event.touches[0]
      if (!touch || !start.current) return
      noteMove(touch.clientX, touch.clientY)
    }
    const onTouchDone = (event: TouchEvent) => {
      syncActiveTouchCount(event)
      // touchend often beats pointerup under jank — kill the timer immediately.
      if ((event.touches?.length ?? 0) === 0) {
        released.current = true
        clearTimer()
        if (maxTravel.current >= LONG_PRESS_STILLNESS_RESET_PX) {
          suppressMenu.current = true
          interruptActivePointer()
        }
      }
    }
    const onDone = (event: PointerEvent) => {
      if (event.pointerId !== id) return
      stopWindowWatch()
    }
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('touchmove', onTouchMove, {
      capture: true,
      passive: true,
    })
    window.addEventListener('touchend', onTouchDone, {
      capture: true,
      passive: true,
    })
    window.addEventListener('touchcancel', onTouchDone, {
      capture: true,
      passive: true,
    })
    window.addEventListener('pointerup', onDone, true)
    window.addEventListener('pointercancel', onDone, true)
    detachWindow.current = () => {
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('touchmove', onTouchMove, true)
      window.removeEventListener('touchend', onTouchDone, true)
      window.removeEventListener('touchcancel', onTouchDone, true)
      window.removeEventListener('pointerup', onDone, true)
      window.removeEventListener('pointercancel', onDone, true)
    }
  }

  return {
    consume: () => {
      if (!fired.current && !cancelled.current) return false
      fired.current = false
      cancelled.current = false
      return true
    },
    onContextMenu: (event) => {
      event.preventDefault?.()
      if (
        !shouldOpenLongPressContextMenu({
          enabled,
          suppressMenu: suppressMenu.current,
          pointerType: pointerType.current,
        })
      ) {
        return
      }
      fired.current = true
      callback.current()
      eatPressFollowup(event)
    },
    onPointerDown: (event) => {
      ensureTouchStreamWatch()
      const id = event?.pointerId
      if (
        !shouldArmLongPress({
          enabled,
          pointerId: typeof id === 'number' ? id : undefined,
        })
      ) {
        // Same finger after a swipe cancel — keep the menu closed.
        suppressMenu.current = true
        clearTimer()
        return
      }
      fired.current = false
      cancelled.current = false
      suppressMenu.current = false
      released.current = false
      sawMove.current = false
      graceUsed.current = false
      maxTravel.current = 0
      pointerType.current = event?.pointerType ?? ''
      pointerId.current = typeof id === 'number' ? id : null
      if (pointerType.current === 'touch') noteTouchPointerDownContact()
      const x = event?.clientX
      const y = event?.clientY
      start.current =
        typeof x === 'number' && typeof y === 'number' ? { x, y } : null
      clearTimer()
      if (typeof id === 'number') watchPointer(id)
      armTimer()
    },
    onPointerMove: (event) => {
      const x = event.clientX
      const y = event.clientY
      if (typeof x !== 'number' || typeof y !== 'number') return
      noteMove(x, y, event)
    },
    onPointerUp: (event) => {
      released.current = true
      if (pointerType.current === 'touch') clearAssumedTouchContact()
      const origin = start.current
      const x = event.clientX
      const y = event.clientY
      if (
        origin &&
        typeof x === 'number' &&
        typeof y === 'number'
      ) {
        const travel = Math.hypot(x - origin.x, y - origin.y)
        if (travel > maxTravel.current) maxTravel.current = travel
        if (shouldCancelLongPressByMove(x - origin.x, y - origin.y)) {
          cancelByMove(event)
        }
      }
      clearTimer()
      start.current = null
      stopWindowWatch()
      if (fired.current || cancelled.current) eatPressFollowup(event)
    },
    onPointerLeave: () => {
      clearTimer()
      if (
        !shouldCancelLongPressOnLeave({
          pointerType: pointerType.current,
          released: released.current,
        })
      ) {
        return
      }
      if (
        !shouldRevokeLongPressOnLeave({
          fired: fired.current,
          maxTravelPx: maxTravel.current,
        })
      ) {
        return
      }
      cancelByMove()
    },
    onPointerCancel: (event) => {
      clearTimer()
      start.current = null
      released.current = true
      if (pointerType.current === 'touch') clearAssumedTouchContact()
      stopWindowWatch()
      suppressMenu.current = true
      if (typeof event?.pointerId === 'number') {
        markLongPressPointerInterrupted(event.pointerId)
      } else {
        interruptActivePointer()
      }
      if (fired.current && !cancelled.current) {
        cancelled.current = true
        revoke.current?.()
      }
      eatPressFollowup(event)
    },
  }
}
