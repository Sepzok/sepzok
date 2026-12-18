import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { beginHostUi, endHostUi } from '../lib/hostUiLane.ts'
import {
  APP_SCREEN_FALLBACK_ROW_H,
  APP_SCREEN_ROW_GAP,
  appScreenNeighbors,
  clampAppScreenIndex,
  cycleAppScreenIndex,
  appScreenIndexForCellId,
  pagerCommitNeedsIdleUnlock,
  resolveAppScreenPageIndex,
  resolveAppScreenPagingLayout,
  paginateAppScreenCells,
  remainingPagerHeight,
  rememberHomeAppScreenPageSize,
  resolveStablePagerViewportH,
} from '../lib/library/appScreenPager.ts'
import { eatFollowingClick } from '../lib/eatFollowingClick.ts'
import {
  markLongPressPointerInterrupted,
  shouldCancelLongPressByMove,
} from '../lib/useLongPress.ts'
import {
  APP_SCREEN_PAGER_WHEEL_IDLE_MS,
  animateShellPagerSettle,
  appScreenPagerDragPx,
  appScreenPagerWheelDeltaPx,
  applyAppScreenPagerWheelDelta,
  clampPagerDrag,
  createAppScreenPagerWheelSession,
  pagerSettleDurationMs,
  pagerVelocityPxPerS,
  recordPagerSample,
  resolvePagerSettle,
  shouldIgnoreAppScreenPagerWheel,
  shouldStartAppScreenPager,
  shouldTreatAppScreenPagerReleaseAsSwipe,
  type AppScreenPagerWheelSession,
  type PagerMotionSample,
  type ShellPagerSide,
} from '../lib/shellPager/shellPager.ts'
import { useT } from '../lib/i18n/react'

const rememberedViewportH: { home: number; library: number; reposition: number } =
  {
    home: 0,
    library: 0,
    reposition: 0,
  }
const rememberedViewportWidth: {
  home: number
  library: number
  reposition: number
} = {
  home: 0,
  library: 0,
  reposition: 0,
}

type AppsScreenSurface = keyof typeof rememberedViewportH

function pageIndexForCellId<T extends { id: string }>(
  pages: readonly (readonly T[])[],
  cellId: string,
): number | null {
  const id = cellId.trim()
  if (!id) return null
  for (let i = 0; i < pages.length; i += 1) {
    if (pages[i]?.some((cell) => cell.id === id)) return i
  }
  return null
}

export function peekRememberedPagerViewportH(
  surface: AppsScreenSurface,
): number {
  return rememberedViewportH[surface] || 0
}

type Props<T extends { id: string }> = {
  cells: T[]
  layoutKey: string
  /** When this changes, snap back to the last screen. Defaults to layoutKey. */
  resetKey?: string
  renderCell: (cell: T) => ReactNode
  surface?: AppsScreenSurface
  /** Jump to the screen that holds this cell (home handoff). */
  focusCellId?: string | null
  /** Keep pagination on this size even if this pager's viewport differs. */
  lockPageSize?: number | null
  /** When there is no user page yet, open this screen instead of the last. */
  initialPageIndex?: number | null
  /**
   * Logical groups (favorites / categories). Each group is split by pageSize
   * into consecutive physical pages. When set, flat `cells` still drive focus
   * lookup but paging uses these groups.
   */
  pageGroups?: T[][] | null
  /** Replace the default dots strip. When set, footer is always shown. */
  footer?: ReactNode
  /** Height reserved for `footer` (defaults to APP_SCREEN_DOTS_H). */
  footerH?: number
  /** Report page count / index / pageSize for an external chrome (home thumb bar). */
  onPageMeta?: (meta: {
    pageCount: number
    pageIndex: number
    pageSize: number
    setPageIndex: (n: number) => void
  }) => void
  /**
   * Swipe follow + settle only. Dot taps do not fire this.
   * `pageIndex` is the destination while dragging toward a neighbor.
   */
  onPaging?: (state: { active: boolean; pageIndex: number }) => void
}

function rememberViewportH(
  surface: AppsScreenSurface,
  next: number,
  width: number,
): number {
  const resolved = resolveStablePagerViewportH({
    current: rememberedViewportH[surface],
    next,
    width,
    lastWidth: rememberedViewportWidth[surface],
  })
  rememberedViewportH[surface] = resolved.height
  rememberedViewportWidth[surface] = resolved.width
  return resolved.height
}

export function LibraryAppsScreenPager<T extends { id: string }>({
  cells,
  layoutKey,
  resetKey,
  renderCell,
  surface = 'library',
  focusCellId = null,
  lockPageSize = null,
  initialPageIndex = null,
  pageGroups = null,
  footer = null,
  footerH,
  onPageMeta,
  onPaging,
}: Props<T>) {
  const t = useT()
  const hostRef = useRef<HTMLDivElement>(null)
  const [viewportH, setViewportH] = useState(
    () => rememberedViewportH[surface] || 0,
  )
  const [rowH, setRowH] = useState(APP_SCREEN_FALLBACK_ROW_H)
  const [rowGap, setRowGap] = useState(APP_SCREEN_ROW_GAP)
  const pageResetKey = resetKey ?? layoutKey
  const [userPageIndex, setUserPageIndex] = useState<number | null>(null)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    locked: boolean
    longPressCleared: boolean
    pageWidth: number
    target: EventTarget | null
  } | null>(null)
  const samplesRef = useRef<PagerMotionSample[]>([])
  const settleCancelRef = useRef<(() => void) | null>(null)
  const settlingRef = useRef(false)
  const heldRef = useRef(false)
  const pendingResetRef = useRef(false)
  const pagingActiveRef = useRef(false)
  const wheelSessionRef = useRef<AppScreenPagerWheelSession | null>(null)
  const wheelIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onPageMetaRef = useRef(onPageMeta)
  onPageMetaRef.current = onPageMeta
  const onPagingRef = useRef(onPaging)
  onPagingRef.current = onPaging
  const safeIndexRef = useRef(0)
  const pageCountRef = useRef(1)
  const focusIndexRef = useRef<number | null>(null)
  const initialPageIndexRef = useRef<number | null>(initialPageIndex)

  const { dotsH, pageSize, pageCount, canPage } = resolveAppScreenPagingLayout({
    viewportH,
    rowH,
    rowGap,
    lockPageSize,
    hasFooter: footer != null,
    footerH,
    cellCount: cells.length,
    groupSizes:
      pageGroups && pageGroups.length > 0
        ? pageGroups.map((group) => group.length)
        : null,
  })
  const pages =
    pageGroups && pageGroups.length > 0
      ? pageGroups.flatMap((group) => paginateAppScreenCells(group, pageSize))
      : paginateAppScreenCells(cells, pageSize)
  const focusIndex = focusCellId
    ? pageIndexForCellId(pages, focusCellId) ??
      appScreenIndexForCellId(cells, pageSize, focusCellId)
    : null
  const safeIndex = resolveAppScreenPageIndex({
    pageCount,
    userPageIndex,
    focusIndex,
    initialPageIndex,
  })
  const neighbors = appScreenNeighbors(safeIndex, pageCount)
  safeIndexRef.current = safeIndex
  pageCountRef.current = pageCount
  focusIndexRef.current = focusIndex
  initialPageIndexRef.current = initialPageIndex

  const applyDrag = useCallback((px: number) => {
    hostRef.current?.style.setProperty('--apps-screen-drag', `${px}px`)
  }, [])

  const reportPaging = useCallback((active: boolean, pageIndex: number) => {
    const nextIndex = clampAppScreenIndex(pageIndex, pageCountRef.current)
    if (!active) {
      if (!pagingActiveRef.current) return
      pagingActiveRef.current = false
      onPagingRef.current?.({ active: false, pageIndex: nextIndex })
      return
    }
    pagingActiveRef.current = true
    onPagingRef.current?.({ active: true, pageIndex: nextIndex })
  }, [])

  const pagingIndexForDragPx = (dragPx: number) => {
    if (dragPx < 0) {
      return cycleAppScreenIndex(safeIndexRef.current, 1, pageCountRef.current)
    }
    if (dragPx > 0) {
      return cycleAppScreenIndex(safeIndexRef.current, -1, pageCountRef.current)
    }
    return safeIndexRef.current
  }

  const holdLane = () => {
    if (heldRef.current) return
    heldRef.current = true
    beginHostUi('apps-screen')
  }

  const releaseLane = () => {
    if (!heldRef.current) return
    heldRef.current = false
    endHostUi('apps-screen')
  }

  const clearWheelIdle = () => {
    if (wheelIdleTimerRef.current != null) {
      clearTimeout(wheelIdleTimerRef.current)
      wheelIdleTimerRef.current = null
    }
  }

  useLayoutEffect(() => {
    if (surface === 'home' && pageSize > 0) {
      rememberHomeAppScreenPageSize(pageSize)
    }
  }, [surface, pageSize])

  useEffect(() => {
    setUserPageIndex(null)
  }, [pageResetKey])

  useLayoutEffect(() => {
    if (focusIndex == null) return
    setUserPageIndex((current) => (current === focusIndex ? current : focusIndex))
  }, [focusCellId, focusIndex])

  useEffect(() => {
    onPageMetaRef.current?.({
      pageCount,
      pageIndex: safeIndex,
      pageSize,
      setPageIndex: setUserPageIndex,
    })
  }, [pageCount, pageSize, safeIndex])

  useLayoutEffect(() => {
    if (!pendingResetRef.current) return
    pendingResetRef.current = false
    clearWheelIdle()
    wheelSessionRef.current = null
    applyDrag(0)
    dragRef.current = null
    samplesRef.current = []
    settlingRef.current = false
    settleCancelRef.current = null
    releaseLane()
    reportPaging(false, safeIndex)
  }, [safeIndex, applyDrag, reportPaging])

  const finishIdle = useCallback(() => {
    clearWheelIdle()
    wheelSessionRef.current = null
    applyDrag(0)
    dragRef.current = null
    samplesRef.current = []
    settlingRef.current = false
    settleCancelRef.current = null
    releaseLane()
    reportPaging(false, safeIndexRef.current)
  }, [applyDrag, reportPaging])

  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const pane =
      host.closest('.shell-pager-pane') ??
      host.closest('[data-apps-screen-frame]')
    const measure = () => {
      const paneRect =
        pane instanceof HTMLElement ? pane.getBoundingClientRect() : null
      const hostRect = host.getBoundingClientRect()
      const page = host.closest('.host-page')
      const pagePadBottom =
        page instanceof HTMLElement
          ? Number.parseFloat(getComputedStyle(page).paddingBottom) || 0
          : 0
      const width = host.clientWidth || paneRect?.width || 0
      const fromHost = Math.max(0, host.clientHeight - pagePadBottom)
      const fromPane = paneRect
        ? remainingPagerHeight({
            paneTop: paneRect.top,
            paneHeight: paneRect.height,
            pagerTop: hostRect.top,
            pagePadBottom,
          })
        : 0
      const next =
        fromHost > 0 && fromPane > 0
          ? Math.min(fromHost, fromPane)
          : fromHost || fromPane
      const height = rememberViewportH(surface, next, width)
      if (height > 0) setViewportH(height)
      const cell = host.querySelector('.apps-icon-cell')
      if (cell instanceof HTMLElement && cell.offsetHeight > 0) {
        const grid = cell.parentElement
        const gap =
          grid instanceof HTMLElement
            ? Number.parseFloat(getComputedStyle(grid).rowGap) ||
              APP_SCREEN_ROW_GAP
            : APP_SCREEN_ROW_GAP
        setRowGap(gap)
        setRowH(cell.offsetHeight + gap)
        if (!observedCell && cell instanceof Element) {
          observedCell = cell
          observer.observe(cell)
        }
      }
    }
    let observedCell: Element | null = null
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(host)
    if (pane instanceof Element) observer.observe(pane)
    const page = host.closest('.host-page')
    if (page instanceof Element) observer.observe(page)
    return () => observer.disconnect()
  }, [layoutKey, cells.length, pageCount, surface])

  useEffect(() => () => {
    settleCancelRef.current?.()
    clearWheelIdle()
    releaseLane()
    if (pagingActiveRef.current) {
      pagingActiveRef.current = false
      onPagingRef.current?.({
        active: false,
        pageIndex: safeIndexRef.current,
      })
    }
  }, [])

  const cancelIconLongPress = (
    target: EventTarget | null,
    pointerId?: number,
  ) => {
    if (typeof pointerId === 'number') {
      markLongPressPointerInterrupted(pointerId)
    }
    if (!(target instanceof Element)) return
    const hit = target.closest('.apps-icon-hit, .apps-icon-cell')
    const init: PointerEventInit = { bubbles: true, cancelable: true }
    if (typeof pointerId === 'number') init.pointerId = pointerId
    hit?.dispatchEvent(new PointerEvent('pointercancel', init))
  }

  const settleFromRelease = (dragPxRaw: number, pageWidth: number) => {
    clearWheelIdle()
    wheelSessionRef.current = null
    const side: ShellPagerSide | null =
      dragPxRaw < 0 ? 'after' : dragPxRaw > 0 ? 'before' : null
    const peek = side
      ? {
          axis: 'x' as const,
          side,
          view: 'library' as const,
          tabId: 'library',
        }
      : null
    const velocityPxPerS = pagerVelocityPxPerS(samplesRef.current)
    const dragPx = clampPagerDrag(dragPxRaw, pageWidth)
    const settle = resolvePagerSettle({
      dragPx,
      velocityPxPerS,
      pageWidth,
      peek,
    })
    settlingRef.current = true
    dragRef.current = null
    const targetIndex =
      settle.commit && side
        ? cycleAppScreenIndex(
            safeIndexRef.current,
            side === 'after' ? 1 : -1,
            pageCountRef.current,
          )
        : safeIndexRef.current
    reportPaging(true, targetIndex)
    const durationMs = pagerSettleDurationMs(
      dragPx,
      settle.to,
      velocityPxPerS,
      pageWidth,
    )
    settleCancelRef.current = animateShellPagerSettle({
      from: dragPx,
      to: settle.to,
      durationMs,
      apply: applyDrag,
      done: () => {
        settleCancelRef.current = null
        if (settle.commit && side) {
          const dir = side === 'after' ? 1 : -1
          const nextUser = cycleAppScreenIndex(
            safeIndexRef.current,
            dir,
            pageCountRef.current,
          )
          const nextSafe = resolveAppScreenPageIndex({
            pageCount: pageCountRef.current,
            userPageIndex: nextUser,
            focusIndex: focusIndexRef.current,
            initialPageIndex: initialPageIndexRef.current,
          })
          // If safeIndex will not change, the layout effect never runs and
          // settlingRef would stay true forever — unlock and snap back.
          if (pagerCommitNeedsIdleUnlock(safeIndexRef.current, nextSafe)) {
            finishIdle()
            return
          }
          pendingResetRef.current = true
          setUserPageIndex(nextUser)
          return
        }
        finishIdle()
      },
    })
  }

  const settleFromReleaseRef = useRef(settleFromRelease)
  settleFromReleaseRef.current = settleFromRelease

  useEffect(() => {
    const host = hostRef.current
    if (!host || !canPage) return
    const onWheel = (event: WheelEvent) => {
      if (settlingRef.current) return
      if (shouldIgnoreAppScreenPagerWheel(event)) return
      if (dragRef.current?.locked) return
      const step = appScreenPagerWheelDeltaPx(event.deltaX, event.deltaY)
      if (step === 0) return
      const prev = wheelSessionRef.current
      const next = prev
        ? applyAppScreenPagerWheelDelta(prev, {
            deltaPx: step,
            timeStamp: event.timeStamp,
          })
        : createAppScreenPagerWheelSession(event.timeStamp, step)
      wheelSessionRef.current = next
      if (!next.locked) return
      event.preventDefault()
      if (!prev?.locked) {
        holdLane()
        const drag = dragRef.current
        if (drag) {
          cancelIconLongPress(drag.target, drag.pointerId)
          dragRef.current = null
        }
      }
      samplesRef.current = next.samples
      const pageWidth = host.clientWidth
      applyDrag(clampPagerDrag(next.accumPx, pageWidth))
      reportPaging(true, pagingIndexForDragPx(next.accumPx))
      clearWheelIdle()
      wheelIdleTimerRef.current = setTimeout(() => {
        wheelIdleTimerRef.current = null
        const session = wheelSessionRef.current
        if (!session?.locked || settlingRef.current) return
        settleFromReleaseRef.current(session.accumPx, pageWidth)
      }, APP_SCREEN_PAGER_WHEEL_IDLE_MS)
    }
    host.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      host.removeEventListener('wheel', onWheel)
      clearWheelIdle()
    }
  }, [applyDrag, canPage, reportPaging])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!canPage || settlingRef.current) return
    if (wheelSessionRef.current?.locked) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    samplesRef.current = [{ t: event.timeStamp, x: 0 }]
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      locked: false,
      longPressCleared: false,
      pageWidth: event.currentTarget.clientWidth,
      target: event.target,
    }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId || settlingRef.current) {
      return
    }
    if (wheelSessionRef.current?.locked) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    const dragPx = appScreenPagerDragPx(dx, dy)
    if (!drag.longPressCleared && shouldCancelLongPressByMove(dx, dy)) {
      drag.longPressCleared = true
      cancelIconLongPress(drag.target, drag.pointerId)
    }
    if (!drag.locked) {
      if (!shouldStartAppScreenPager(dx, dy)) return
      drag.locked = true
      holdLane()
      drag.pageWidth = event.currentTarget.clientWidth
      cancelIconLongPress(drag.target, drag.pointerId)
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        /* pointer already released or synthetic */
      }
      reportPaging(true, pagingIndexForDragPx(dragPx))
    } else {
      reportPaging(true, pagingIndexForDragPx(dragPx))
    }
    event.preventDefault()
    samplesRef.current = recordPagerSample(samplesRef.current, {
      t: event.timeStamp,
      x: dragPx,
    })
    applyDrag(clampPagerDrag(dragPx, drag.pageWidth))
  }

  const releaseCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* already released */
    }
  }

  const onPointerUpCapture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId || settlingRef.current) {
      return
    }
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (
      !shouldTreatAppScreenPagerReleaseAsSwipe({
        locked: drag.locked,
        dx,
        dy,
      })
    ) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    eatFollowingClick()
    if (!drag.locked) {
      drag.locked = true
      holdLane()
      cancelIconLongPress(drag.target, drag.pointerId)
    }
    releaseCapture(event)
    const dragPx = appScreenPagerDragPx(dx, dy)
    samplesRef.current = recordPagerSample(samplesRef.current, {
      t: event.timeStamp,
      x: dragPx,
    })
    settleFromRelease(dragPx, drag.pageWidth)
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return
    dragRef.current = null
    samplesRef.current = []
  }

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.isTrusted) return
    const drag = dragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return
    if (drag.locked) {
      releaseCapture(event)
      settlingRef.current = true
      dragRef.current = null
      const dragPx = appScreenPagerDragPx(
        event.clientX - drag.startX,
        event.clientY - drag.startY,
      )
      settleCancelRef.current = animateShellPagerSettle({
        from: clampPagerDrag(dragPx, drag.pageWidth),
        to: 0,
        durationMs: pagerSettleDurationMs(dragPx, 0, 0, drag.pageWidth),
        apply: applyDrag,
        done: finishIdle,
      })
      return
    }
    dragRef.current = null
    samplesRef.current = []
  }

  const center = pages[safeIndex] ?? []
  const before =
    neighbors.before != null ? (pages[neighbors.before] ?? []) : null
  const after = neighbors.after != null ? (pages[neighbors.after] ?? []) : null

  const renderPage = (pageCells: T[]) => (
    <div className="apps-icon-grid">
      {pageCells.map((cell) => renderCell(cell))}
    </div>
  )

  return (
    <div
      ref={hostRef}
      className="apps-screen-pager"
      data-no-shell-pager=""
      style={
        viewportH > 0
          ? {
              height: `${viewportH}px`,
              ['--apps-screen-dots-h' as string]: `${dotsH}px`,
            }
          : undefined
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUpCapture={onPointerUpCapture}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <div className="apps-screen-track">
        {before ? (
          <div className="apps-screen-pane" data-side="before" aria-hidden>
            {renderPage(before)}
          </div>
        ) : null}
        <div className="apps-screen-pane">{renderPage(center)}</div>
        {after ? (
          <div className="apps-screen-pane" data-side="after" aria-hidden>
            {renderPage(after)}
          </div>
        ) : null}
      </div>
      {footer != null ? (
        <div className="apps-screen-dots apps-screen-dots--chrome">{footer}</div>
      ) : onPageMeta ? null : canPage ? (
        /* External chrome (home linked) owns dots via onPageMeta — do not double-render. */
        <div
          className="apps-screen-dots"
          role="tablist"
          aria-label={t('library.apps.screensAria')}
        >
          {pages.map((_, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={index === safeIndex}
              aria-label={t('library.apps.screenDot', { n: index + 1 })}
              className={`apps-screen-dot${index === safeIndex ? ' is-on' : ''}`}
              onClick={() => setUserPageIndex(index)}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
