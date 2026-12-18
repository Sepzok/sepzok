/**
 * Vertical device-node paging settle — same crisp timing as horizontal
 * icon-screen pager (pagerSettleDurationMs + easeOutCubic), not CSS snap /
 * scrollTo({ behavior: 'smooth' }).
 */

import { pageSwitcherAxis, type PageSwitcherAxis } from '../shellPager/gesture.ts'
import {
  animateShellPagerSettle,
  clampPagerDrag,
  pagerSettleDurationMs,
  pagerVelocityPxPerS,
  recordPagerSample,
  PAGER_COMMIT_RATIO,
  PAGER_FLING_PX_PER_S,
  SHELL_PAGER_BLOCK_SELECTOR,
  type PagerMotionSample,
} from '../shellPager/shellPager.ts'

export function homeNodePageIndex(
  scrollTop: number,
  pageH: number,
  pageCount: number,
): number {
  if (!(pageH > 0) || pageCount <= 0) return 0
  return Math.max(0, Math.min(pageCount - 1, Math.round(scrollTop / pageH)))
}

export function homeNodePageTop(index: number, pageH: number): number {
  if (!(pageH > 0) || index <= 0) return 0
  return index * pageH
}

export function resolveHomeNodeScrollSettle(input: {
  startScrollTop: number
  scrollTop: number
  velocityPxPerS: number
  pageH: number
  pageCount: number
}): { top: number; index: number; commit: boolean } {
  const { pageH, pageCount } = input
  if (!(pageH > 0) || pageCount <= 0) {
    return { top: 0, index: 0, commit: false }
  }
  const startIndex = homeNodePageIndex(
    input.startScrollTop,
    pageH,
    pageCount,
  )
  const dragPx = input.scrollTop - input.startScrollTop
  const flungNext = input.velocityPxPerS >= PAGER_FLING_PX_PER_S
  const flungPrev = input.velocityPxPerS <= -PAGER_FLING_PX_PER_S
  const farNext = dragPx >= pageH * PAGER_COMMIT_RATIO
  const farPrev = dragPx <= -pageH * PAGER_COMMIT_RATIO
  let index = startIndex
  if (flungNext || farNext) {
    index = Math.min(pageCount - 1, startIndex + 1)
  } else if (flungPrev || farPrev) {
    index = Math.max(0, startIndex - 1)
  }
  return {
    top: homeNodePageTop(index, pageH),
    index,
    commit: index !== startIndex,
  }
}

function clampHomeNodeScrollTop(
  raw: number,
  maxScroll: number,
  pageH: number,
): number {
  if (raw < 0) return clampPagerDrag(raw, pageH)
  if (raw > maxScroll) {
    return maxScroll + clampPagerDrag(raw - maxScroll, pageH)
  }
  return raw
}

export function animateHomeNodeScrollTo(
  scroller: HTMLElement,
  toTop: number,
  opts?: {
    from?: number
    velocityPxPerS?: number
    onDone?: () => void
  },
): () => void {
  const pageH = Math.max(1, scroller.clientHeight)
  const from = opts?.from ?? scroller.scrollTop
  const to = Math.max(0, toTop)
  const durationMs = pagerSettleDurationMs(
    from,
    to,
    opts?.velocityPxPerS ?? 0,
    pageH,
  )
  return animateShellPagerSettle({
    from,
    to,
    durationMs,
    apply: (px) => {
      scroller.scrollTop = px
    },
    done: () => {
      scroller.scrollTop = to
      opts?.onDone?.()
    },
  })
}

export type HomeNodeSnapController = {
  scrollToIndex: (index: number, opts?: { instant?: boolean }) => void
  destroy: () => void
}

type DragSession = {
  pointerId: number
  startX: number
  startY: number
  startScrollTop: number
  axis: PageSwitcherAxis | null
  samples: PagerMotionSample[]
}

/**
 * Take over vertical settle on a full-page node scroller. Horizontal travel
 * stays with the icon pager (Y lock needs a clearly vertical pull).
 */
export function bindHomeNodeSnapScroller(
  scroller: HTMLElement,
  opts: {
    getPageCount: () => number
    /** Fired when a page has settled. Not called while the finger is down. */
    onIndex?: (index: number) => void
  },
): HomeNodeSnapController {
  let settleCancel: (() => void) | null = null
  let drag: DragSession | null = null
  let settling = false

  const pageMetrics = () => {
    const pageH = scroller.clientHeight
    const pageCount = Math.max(1, opts.getPageCount())
    const maxScroll = Math.max(0, (pageCount - 1) * pageH)
    return { pageH, pageCount, maxScroll }
  }

  const publishIndex = () => {
    const { pageH, pageCount } = pageMetrics()
    opts.onIndex?.(homeNodePageIndex(scroller.scrollTop, pageH, pageCount))
  }

  const cancelSettle = () => {
    settleCancel?.()
    settleCancel = null
    settling = false
  }

  const runSettle = (
    from: number,
    to: number,
    velocityPxPerS: number,
  ) => {
    cancelSettle()
    settling = true
    settleCancel = animateHomeNodeScrollTo(scroller, to, {
      from,
      velocityPxPerS,
      onDone: () => {
        settleCancel = null
        settling = false
        publishIndex()
      },
    })
  }

  const snapNearest = (velocityPxPerS = 0) => {
    const { pageH, pageCount } = pageMetrics()
    const from = scroller.scrollTop
    const index = homeNodePageIndex(from, pageH, pageCount)
    const to = homeNodePageTop(index, pageH)
    if (Math.abs(to - from) < 0.5) {
      scroller.scrollTop = to
      publishIndex()
      return
    }
    runSettle(from, to, velocityPxPerS)
  }

  const scrollToIndex = (index: number, opts?: { instant?: boolean }) => {
    const { pageH, pageCount } = pageMetrics()
    const safe = Math.max(0, Math.min(pageCount - 1, Math.round(index)))
    const to = homeNodePageTop(safe, pageH)
    const from = scroller.scrollTop
    if (opts?.instant || Math.abs(to - from) < 0.5) {
      cancelSettle()
      scroller.scrollTop = to
      publishIndex()
      return
    }
    runSettle(from, to, 0)
  }

  const shouldIgnoreTarget = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return false
    return Boolean(target.closest(SHELL_PAGER_BLOCK_SELECTOR))
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (settling) cancelSettle()
    if (shouldIgnoreTarget(event.target)) return
    drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollTop: scroller.scrollTop,
      axis: null,
      samples: [{ t: event.timeStamp, x: scroller.scrollTop }],
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    const axis = pageSwitcherAxis(dx, dy, drag.axis)
    if (!axis) return
    if (axis === 'x') {
      // Horizontal icon pager owns this gesture.
      drag = null
      return
    }
    if (drag.axis !== 'y') {
      drag.axis = 'y'
      drag.startY = event.clientY
      drag.startScrollTop = scroller.scrollTop
      drag.samples = [{ t: event.timeStamp, x: scroller.scrollTop }]
      try {
        scroller.setPointerCapture(event.pointerId)
      } catch {
        /* already captured elsewhere */
      }
    }
    event.preventDefault()
    const { pageH, maxScroll } = pageMetrics()
    const fingerDy = event.clientY - drag.startY
    const raw = drag.startScrollTop - fingerDy
    const next = clampHomeNodeScrollTop(raw, maxScroll, pageH)
    scroller.scrollTop = next
    drag.samples = recordPagerSample(drag.samples, {
      t: event.timeStamp,
      x: next,
    })
  }

  const finishPointer = (event: PointerEvent) => {
    if (!drag || drag.pointerId !== event.pointerId) return
    const session = drag
    drag = null
    try {
      if (scroller.hasPointerCapture(event.pointerId)) {
        scroller.releasePointerCapture(event.pointerId)
      }
    } catch {
      /* already released */
    }
    if (session.axis !== 'y') {
      // Native travel before axis lock can leave a mid-page offset.
      snapNearest(0)
      return
    }
    const { pageH, pageCount } = pageMetrics()
    const velocityPxPerS = pagerVelocityPxPerS(session.samples)
    const settle = resolveHomeNodeScrollSettle({
      startScrollTop: session.startScrollTop,
      scrollTop: scroller.scrollTop,
      velocityPxPerS,
      pageH,
      pageCount,
    })
    runSettle(scroller.scrollTop, settle.top, velocityPxPerS)
  }

  const onPointerUp = (event: PointerEvent) => finishPointer(event)
  const onPointerCancel = (event: PointerEvent) => finishPointer(event)

  // Chromium 97 (installed WebView floor) has no scrollend. Snap after scroll goes quiet.
  let idleTimer = 0
  const onScroll = () => {
    if (settling || drag) return
    window.clearTimeout(idleTimer)
    idleTimer = window.setTimeout(() => {
      idleTimer = 0
      if (settling || drag) return
      snapNearest(0)
    }, 120)
  }

  const onWheel = (event: WheelEvent) => {
    if (event.ctrlKey || event.metaKey) return
    if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return
    if (settling) return
    const { pageH, pageCount } = pageMetrics()
    if (pageCount <= 1 || !(pageH > 0)) return
    event.preventDefault()
    const from = scroller.scrollTop
    const index = homeNodePageIndex(from, pageH, pageCount)
    const dir = event.deltaY > 0 ? 1 : -1
    const next = Math.max(0, Math.min(pageCount - 1, index + dir))
    const to = homeNodePageTop(next, pageH)
    if (Math.abs(to - from) < 0.5) return
    runSettle(from, to, 0)
  }

  scroller.addEventListener('pointerdown', onPointerDown, true)
  scroller.addEventListener('pointermove', onPointerMove, {
    passive: false,
    capture: true,
  })
  scroller.addEventListener('pointerup', onPointerUp, true)
  scroller.addEventListener('pointercancel', onPointerCancel, true)
  scroller.addEventListener('wheel', onWheel, { passive: false })
  scroller.addEventListener('scroll', onScroll, { passive: true })

  return {
    scrollToIndex,
    destroy: () => {
      cancelSettle()
      window.clearTimeout(idleTimer)
      drag = null
      scroller.removeEventListener('pointerdown', onPointerDown, true)
      scroller.removeEventListener('pointermove', onPointerMove, true)
      scroller.removeEventListener('pointerup', onPointerUp, true)
      scroller.removeEventListener('pointercancel', onPointerCancel, true)
      scroller.removeEventListener('wheel', onWheel)
      scroller.removeEventListener('scroll', onScroll)
    },
  }
}
