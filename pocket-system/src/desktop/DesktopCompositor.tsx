import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  autoLayoutDesktopFrames,
  closeDesktopSlot,
  desktopFocusViewKey,
  desktopLayoutMode,
  isDesktopFrameZoomed,
  isDesktopHomePhoneShellEnabled,
  maxFitDesktopPhoneFrame,
  moveDesktopSlotFrame,
  navigateFocusedSlot,
  openRunInSlots,
  reconcileDesktopFrames,
  resolveDockPlacement,
  scaleDesktopFramesOnResize,
  toggleZoomDesktopFrame,
  touchSlotFocus,
  type DesktopDockPlacement,
  type DesktopShellView,
  type DesktopSlot,
  type DesktopSlotView,
} from './desktopSlots.ts'
import { postDshHomeSelectMineApp } from '../dsh/dshHomeBridge.ts'
import { PencilEditIcon, RefreshIcon } from '../components/icons.tsx'
import {
  assignDesktopRunSurfaceTiers,
  desktopRunTierRowsFromSlots,
  type DesktopSurfaceTier,
} from './desktopSurfaceTiers.ts'
import { DesktopRunPool } from './DesktopRunPool.tsx'
import { LauncherDock } from '../components/LauncherDock.tsx'
import { t } from '../lib/i18n/runtime.ts'
import {
  DesktopRunRail,
  type DesktopRunAppMeta,
} from './DesktopRunRail.tsx'
import './desktop-compositor.css'

const DRAG_THRESHOLD_PX = 4

/** Home popup morph: parked (warm/hidden) → opening → open → closing → parked. */
type HomePopPhase = 'parked' | 'opening' | 'open' | 'closing'

const HOME_POP_FALLBACK_TRANSFORM = 'translate(-48px, 0) scale(0.06)'

function prefersReducedMotion(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * Translate+scale so the phone's layout center sits on the Dock Home icon.
 * Use offset box (not getBoundingClientRect): while parked/from-icon the phone
 * is already transformed, and rect would be the tiny visual bounds.
 */
function measureHomePopClosedTransform(
  root: HTMLElement,
  phone: HTMLElement,
): string | null {
  const icon = root.querySelector(
    '[data-testid="mac-desktop-dock"] [data-shell-tab="home"] .launcher-dock-icon-wrap',
  )
  if (!(icon instanceof HTMLElement)) return null
  const parent = phone.offsetParent
  if (!(parent instanceof HTMLElement)) return null
  const ir = icon.getBoundingClientRect()
  const parentRect = parent.getBoundingClientRect()
  const w = phone.offsetWidth
  const h = phone.offsetHeight
  if (w < 8 || h < 8) return null
  const layoutLeft = parentRect.left + phone.offsetLeft
  const layoutTop = parentRect.top + phone.offsetTop
  const px = layoutLeft + w / 2
  const py = layoutTop + h / 2
  const ix = ir.left + ir.width / 2
  const iy = ir.top + ir.height / 2
  const s = Math.max(0.04, Math.min(ir.width / w, ir.height / h))
  return `translate(${Math.round(ix - px)}px, ${Math.round(iy - py)}px) scale(${s})`
}

export type DesktopCompositorProps = {
  children: ReactNode
  /** Host SPA view — drives shell vs run-grid stage. */
  hostView: string
  /** Active light-app id when hostView is run. */
  activeAppId: string | null
  /** Title shown in the focused phone title bar. */
  activeAppTitle?: string | null
  /** Apply host navigation when the focused surface changes. */
  onFocusView: (view: DesktopSlotView) => void
  /** Reload the focused light app from disk (title-bar / ⌘R). */
  onReloadRun?: (appId: string) => void
  /**
   * Edit the focused light app (Mac / non-DSH). DSH embed posts to parent and
   * opens「我的」3栏 with that app selected instead.
   */
  onEditRun?: (appId: string) => void
  /** Resolve name/icon for the right-hand running-apps rail. */
  resolveRunApp?: (appId: string) => DesktopRunAppMeta | null
  /**
   * Live run surface for each hot/warm phone. Cold slots omit this (screen-off).
   * When omitted, run phones stay empty aside from screen-off / chrome.
   */
  renderRunSurface?: (args: {
    appId: string
    slotId: string
    tier: 'hot' | 'warm'
    surfaceActive: boolean
  }) => ReactNode
  dockPreference?: DesktopDockPlacement
  settingsBadge?: boolean
}

function slotLabel(view: DesktopSlotView): string {
  switch (view.kind) {
    case 'home':
      return t('chrome.tab.home')
    case 'project':
      return t('chrome.dock.project')
    case 'studio':
      return t('chrome.nav.quickCreate')
    case 'library':
      return t('chrome.tab.library')
    case 'discover':
      return t('chrome.tab.discover')
    case 'settings':
      return t('chrome.tab.settings')
    case 'run':
      return view.appId
    default:
      return '…'
  }
}

function shellViewFromDockId(
  id: string,
): DesktopShellView | null {
  if (id === 'home') return { kind: 'home' }
  if (id === 'project') return { kind: 'project' }
  if (id === 'manage') return { kind: 'library' }
  if (id === 'discover') return { kind: 'discover' }
  if (id === 'settings') return { kind: 'settings' }
  return null
}

export function DesktopCompositor({
  children,
  hostView,
  activeAppId,
  activeAppTitle = null,
  onFocusView,
  onReloadRun,
  onEditRun,
  resolveRunApp,
  renderRunSurface,
  dockPreference = 'auto',
  settingsBadge,
}: DesktopCompositorProps) {
  /**
   * DSH embed only affects wallpaper / host class. Home is a transient launcher
   * popup for every desktop grid (DSH + Mac / DEV), not a pinned phone slot.
   */
  const dshDesktopEmbed = isDesktopHomePhoneShellEnabled()
  const [desk, setDesk] = useState(() => ({
    slots: [] as DesktopSlot[],
    focusId: '' as string,
  }))
  const { slots, focusId } = desk
  /** Local dismiss so dock Home can reopen while hostView stays on home. */
  const [homeDismissed, setHomeDismissed] = useState(false)
  /** Visual phase for dock-icon morph (stays mounted while parked for warm home). */
  const [homePopPhase, setHomePopPhase] = useState<HomePopPhase>('parked')
  const [homePopClosedTf, setHomePopClosedTf] = useState(
    HOME_POP_FALLBACK_TRANSFORM,
  )
  const [windowSize, setWindowSize] = useState({ w: 1280, h: 800 })
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 })
  const rootRef = useRef<HTMLDivElement | null>(null)
  const homePhoneRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const stageSizeRef = useRef(stageSize)
  stageSizeRef.current = stageSize
  const prevStageLayoutRef = useRef({ w: 0, h: 0 })
  const liveMountsRef = useRef(new Map<string, HTMLElement>())
  const [liveMountEpoch, setLiveMountEpoch] = useState(0)
  /**
   * Stable per-slot ref callbacks. Do not pass a new arrow into `ref=` each
   * render (React then calls null → el every commit); bumping liveMountEpoch
   * on that path loops into BootErrorBoundary.
   */
  const liveMountRefCbs = useRef(
    new Map<string, (el: HTMLElement | null) => void>(),
  )
  const homeLiveElRef = useRef<HTMLElement | null>(null)
  const [homeLiveEl, setHomeLiveEl] = useState<HTMLElement | null>(null)
  const dragRef = useRef<{
    slotId: string
    pointerId: number
    startClientX: number
    startClientY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

  const bindLiveMount = useCallback((slotId: string, el: HTMLElement | null) => {
    const map = liveMountsRef.current
    if (el) {
      if (map.get(slotId) === el) return
      map.set(slotId, el)
    } else if (map.has(slotId)) {
      map.delete(slotId)
    } else {
      return
    }
    setLiveMountEpoch((n) => n + 1)
  }, [])

  const liveMountRefFor = useCallback(
    (slotId: string) => {
      const cache = liveMountRefCbs.current
      let cb = cache.get(slotId)
      if (!cb) {
        cb = (el: HTMLElement | null) => {
          bindLiveMount(slotId, el)
        }
        cache.set(slotId, cb)
      }
      return cb
    },
    [bindLiveMount],
  )

  useEffect(() => {
    const liveIds = new Set(
      slots.filter((s) => s.view.kind === 'run').map((s) => s.id),
    )
    for (const id of [...liveMountRefCbs.current.keys()]) {
      if (!liveIds.has(id)) liveMountRefCbs.current.delete(id)
    }
    for (const id of [...liveMountsRef.current.keys()]) {
      if (!liveIds.has(id)) liveMountsRef.current.delete(id)
    }
  }, [slots])

  const bindHomeLive = useCallback((el: HTMLElement | null) => {
    homeLiveElRef.current = el
    setHomeLiveEl((prev) => (prev === el ? prev : el))
  }, [])

  useEffect(() => {
    if (dshDesktopEmbed) {
      document.documentElement.classList.add('dsh-desktop-embed')
    }
    let cancelled = false
    void import('../lib/hostWallpaper.ts').then((m) => {
      if (!cancelled) void m.hydrateDesktopHostWallpaper()
    })
    return () => {
      cancelled = true
      if (dshDesktopEmbed) {
        document.documentElement.classList.remove('dsh-desktop-embed')
      }
    }
  }, [dshDesktopEmbed])

  useEffect(() => {
    const onResize = () =>
      setWindowSize({ w: window.innerWidth, h: window.innerHeight })
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const apply = (w: number, h: number) => {
      setStageSize((prev) => {
        if (prev.w === w && prev.h === h) return prev
        return { w, h }
      })
    }
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const { width, height } = entry.contentRect
      apply(Math.floor(width), Math.floor(height))
    })
    ro.observe(el)
    apply(Math.floor(el.clientWidth), Math.floor(el.clientHeight))
    return () => ro.disconnect()
  }, [hostView, activeAppId])

  // Relayout when stage size changes.
  useEffect(() => {
    if (stageSize.w <= 0 || stageSize.h <= 0) return
    const prev = prevStageLayoutRef.current
    setDesk((d) => {
      if (d.slots.length === 0) return d
      const nextSlots =
        prev.w > 0 &&
        prev.h > 0 &&
        (prev.w !== stageSize.w || prev.h !== stageSize.h) &&
        d.slots.some((s) => s.frame)
          ? scaleDesktopFramesOnResize(
              d.slots,
              prev.w,
              prev.h,
              stageSize.w,
              stageSize.h,
            )
          : reconcileDesktopFrames(d.slots, stageSize.w, stageSize.h)
      return { ...d, slots: nextSlots }
    })
    prevStageLayoutRef.current = { w: stageSize.w, h: stageSize.h }
  }, [stageSize.w, stageSize.h])

  const placement = resolveDockPlacement(
    dockPreference,
    windowSize.w,
    windowSize.h,
  )

  /** Host uses `scene` for the springboard; `home` is legacy / dock focus. */
  const onHomeSurface = hostView === 'home' || hostView === 'scene'
  const fullPageShell =
    hostView === 'studio' ||
    hostView === 'library' ||
    hostView === 'chat' ||
    hostView === 'discover' ||
    hostView === 'settings'
  /**
   * Phone canvas for home (idle / launcher) and run. Full-page shell only for
   * create / library / discover / settings.
   */
  const phoneGridActive = !fullPageShell
  /** Dock Home opens this popup; opening an app leaves home and dismisses it. */
  const homeLauncherOpen = onHomeSurface && !homeDismissed
  const homePopFromIcon =
    homePopPhase === 'opening' || homePopPhase === 'closing'
  const homePopParked = homePopPhase === 'parked'
  const homePopInteractive =
    homePopPhase === 'open' || homePopPhase === 'opening'
  /**
   * While the Home morph is on screen, keep run phones visually quiet: no
   * focus outline / chrome flip, and defer openRun until parked (avoids a
   * host view thrash that jitters already-open light apps).
   */
  const homePopBlocksRunFocus = homePopPhase !== 'parked'
  const pendingFocusRunAfterHomeCloseRef = useRef(false)

  const refreshHomePopClosedTransform = useCallback(() => {
    const root = rootRef.current
    const phone = homePhoneRef.current
    if (!root || !phone) return
    const tf = measureHomePopClosedTransform(root, phone)
    if (tf) setHomePopClosedTf(tf)
  }, [])

  // Leaving home (e.g. open app) clears dismiss so the next Home press opens again.
  useEffect(() => {
    if (!onHomeSurface) setHomeDismissed(false)
  }, [onHomeSurface])

  // Dock-icon morph: open/close toward the Home slot.
  useEffect(() => {
    if (homeLauncherOpen) {
      if (homePopPhase === 'parked' || homePopPhase === 'closing') {
        // Re-open cancels a pending post-close focus restore.
        pendingFocusRunAfterHomeCloseRef.current = false
        refreshHomePopClosedTransform()
        if (prefersReducedMotion()) {
          setHomePopPhase('open')
        } else {
          setHomePopPhase('opening')
        }
      }
      return
    }
    if (homePopPhase === 'open' || homePopPhase === 'opening') {
      refreshHomePopClosedTransform()
      if (prefersReducedMotion()) {
        setHomePopPhase('parked')
      } else {
        setHomePopPhase('closing')
      }
    }
  }, [homeLauncherOpen, homePopPhase, refreshHomePopClosedTransform])

  useEffect(() => {
    if (homePopPhase !== 'opening') return
    let cancelled = false
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!cancelled) setHomePopPhase('open')
      })
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(id)
    }
  }, [homePopPhase])

  // Closing morph: transitionend parks; timeout if the event is skipped.
  useEffect(() => {
    if (homePopPhase !== 'closing') return
    const timer = window.setTimeout(() => {
      setHomePopPhase((p) => (p === 'closing' ? 'parked' : p))
    }, 420)
    return () => window.clearTimeout(timer)
  }, [homePopPhase])

  // Remeasure only while fully open so mid-morph CSS vars do not jump.
  useEffect(() => {
    if (homePopPhase !== 'open') return
    refreshHomePopClosedTransform()
  }, [
    homePopPhase,
    placement,
    stageSize.w,
    stageSize.h,
    windowSize.w,
    windowSize.h,
    refreshHomePopClosedTransform,
  ])

  // Sync host openRun → run slot + focus; place new frames.
  useEffect(() => {
    if (hostView !== 'run' || !activeAppId) return
    setDesk((d) => {
      const r = openRunInSlots(d.slots, activeAppId)
      if (r.focusId === d.focusId && r.slots === d.slots) return d
      const sameFocus =
        r.focusId === d.focusId &&
        r.slots.length === d.slots.length &&
        r.slots.every((s, i) => {
          const prev = d.slots[i]
          return (
            prev &&
            prev.id === s.id &&
            desktopFocusViewKey(prev.view) === desktopFocusViewKey(s.view)
          )
        })
      if (sameFocus) return d
      const stage = stageSizeRef.current
      const placed =
        stage.w > 0 && stage.h > 0
          ? reconcileDesktopFrames(r.slots, stage.w, stage.h)
          : r.slots
      return { slots: placed, focusId: r.focusId }
    })
  }, [hostView, activeAppId])

  const focusSlot = useMemo(
    () => slots.find((s) => s.id === focusId) ?? slots[0],
    [slots, focusId],
  )

  const onFocusViewRef = useRef(onFocusView)
  onFocusViewRef.current = onFocusView
  const lastFocusKeyRef = useRef<string>('')

  // When user picks a parked phone cell, sync host to that surface.
  // While home launcher / idle home is up, do not pull host back onto a run
  // slot (Dock Home would immediately bounce to the last run).
  useEffect(() => {
    if (!phoneGridActive || !focusSlot) return
    if (onHomeSurface) return
    if (focusSlot.view.kind !== 'run') return
    const key = desktopFocusViewKey(focusSlot.view)
    if (key === lastFocusKeyRef.current) return
    if (focusSlot.view.appId === activeAppId) {
      lastFocusKeyRef.current = key
      return
    }
    lastFocusKeyRef.current = key
    onFocusViewRef.current(focusSlot.view)
  }, [phoneGridActive, focusSlot, activeAppId, onHomeSurface])

  const openShell = (view: DesktopShellView) => {
    if (view.kind === 'home') setHomeDismissed(false)
    lastFocusKeyRef.current = desktopFocusViewKey(view)
    onFocusView(view)
  }

  /**
   * After Home dismiss: restore local phone focus only. Do not call
   * onFocusView/openRun — that host navigation flashed open light apps a beat
   * after the morph. Canvas run phones stay live while hostView stays home.
   */
  const softFocusLatestRun = useCallback(() => {
    const runs = slots.filter((s) => s.view.kind === 'run')
    if (runs.length === 0) return false
    const latest = [...runs].sort(
      (a, b) => b.lastFocusedAt - a.lastFocusedAt,
    )[0]!
    if (latest.view.kind !== 'run') return false
    setDesk((d) => {
      if (d.focusId === latest.id) return d
      return {
        focusId: latest.id,
        slots: touchSlotFocus(d.slots, latest.id),
      }
    })
    lastFocusKeyRef.current = desktopFocusViewKey(latest.view)
    return true
  }, [slots])

  const closeHomeLauncher = useCallback(() => {
    setHomeDismissed(true)
    // Soft-focus after the icon morph finishes (not openRun in the same beat).
    pendingFocusRunAfterHomeCloseRef.current = true
  }, [])

  useEffect(() => {
    if (homePopPhase !== 'parked') return
    if (!pendingFocusRunAfterHomeCloseRef.current) return
    pendingFocusRunAfterHomeCloseRef.current = false
    if (!softFocusLatestRun()) {
      // Idle desktop: stay on home surface with launcher hidden.
      lastFocusKeyRef.current = desktopFocusViewKey({ kind: 'home' })
    }
  }, [homePopPhase, softFocusLatestRun])

  useEffect(() => {
    if (!homeLauncherOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeHomeLauncher()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [homeLauncherOpen, closeHomeLauncher])

  const selectSlot = (id: string) => {
    setDesk((d) => ({
      focusId: id,
      slots: touchSlotFocus(d.slots, id),
    }))
  }

  const tidyAll = useCallback(() => {
    const stage = stageSizeRef.current
    if (stage.w <= 0 || stage.h <= 0) return
    setDesk((d) => ({
      ...d,
      slots: autoLayoutDesktopFrames(d.slots, stage.w, stage.h),
    }))
  }, [])

  const onEmptyDesktopDoubleClick = (
    e: React.MouseEvent<HTMLDivElement>,
  ) => {
    // Stage padding or empty canvas — not a phone slot.
    if (e.target !== e.currentTarget) return
    tidyAll()
  }

  const endDrag = useCallback((el: HTMLElement, pointerId: number) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== pointerId) return
    dragRef.current = null
    try {
      el.releasePointerCapture(pointerId)
    } catch {
      /* already released */
    }
    if (!drag.moved) {
      selectSlot(drag.slotId)
    }
  }, [])

  const onDragPointerDown = (
    e: ReactPointerEvent<HTMLElement>,
    slot: DesktopSlot,
  ) => {
    if (e.button !== 0) return
    if (!slot.frame) return
    e.preventDefault()
    e.stopPropagation()
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    dragRef.current = {
      slotId: slot.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: slot.frame.x,
      originY: slot.frame.y,
      moved: false,
    }
    selectSlot(slot.id)
  }

  const onDragPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    const dx = e.clientX - drag.startClientX
    const dy = e.clientY - drag.startClientY
    if (
      !drag.moved &&
      Math.hypot(dx, dy) < DRAG_THRESHOLD_PX
    ) {
      return
    }
    drag.moved = true
    const stage = stageSizeRef.current
    setDesk((d) => ({
      ...d,
      slots: moveDesktopSlotFrame(
        d.slots,
        drag.slotId,
        drag.originX + dx,
        drag.originY + dy,
        stage.w,
        stage.h,
      ),
    }))
  }

  const onDragPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    endDrag(e.currentTarget, e.pointerId)
  }

  const closeSlot = (slot: DesktopSlot) => {
    const stage = stageSizeRef.current
    const r = closeDesktopSlot(slots, slot.id, stage.w, stage.h)
    const focused =
      r.slots.find((s) => s.id === r.focusId) ?? r.slots[0] ?? null
    const nextFocus: DesktopSlotView = focused ? focused.view : { kind: 'home' }
    setDesk({ slots: r.slots, focusId: r.focusId })
    if (nextFocus.kind === 'home') setHomeDismissed(false)
    lastFocusKeyRef.current = desktopFocusViewKey(nextFocus)
    onFocusView(nextFocus)
  }

  const minimizeSlot = (_slot: DesktopSlot) => {
    // Keep run phones in the grid; open the home launcher popup.
    setHomeDismissed(false)
    lastFocusKeyRef.current = desktopFocusViewKey({ kind: 'home' })
    onFocusView({ kind: 'home' })
  }

  const zoomSlot = (slot: DesktopSlot) => {
    const stage = stageSizeRef.current
    if (!slot.frame || stage.w <= 0 || stage.h <= 0) return
    setDesk((d) => ({
      ...d,
      focusId: slot.id,
      slots: d.slots.map((s) => {
        if (s.id !== slot.id || !s.frame) return s
        return {
          ...s,
          frame: toggleZoomDesktopFrame(s.frame, stage.w, stage.h),
          lastFocusedAt: Date.now(),
        }
      }),
    }))
  }

  const reloadSlot = (slot: DesktopSlot) => {
    if (slot.view.kind !== 'run') return
    onReloadRun?.(slot.view.appId)
  }

  const editSlot = (slot: DesktopSlot) => {
    if (slot.view.kind !== 'run') return
    const appId = slot.view.appId
    // DSH Sepzok desktop iframe →「我的」3栏 + select app (middle chat = AI).
    if (dshDesktopEmbed && typeof window !== 'undefined') {
      postDshHomeSelectMineApp(appId)
      return
    }
    onEditRun?.(appId)
  }

  const runSlots = slots.filter((s) => s.view.kind === 'run')
  const hasRunRail = runSlots.length > 0
  const slotCount = slots.length
  const layoutMode = desktopLayoutMode(slots)
  const runTiers = useMemo(
    () =>
      assignDesktopRunSurfaceTiers(
        desktopRunTierRowsFromSlots(slots),
        focusId,
      ),
    [slots, focusId],
  )

  const runPoolEntries = useMemo(() => {
    void liveMountEpoch
    return runSlots.map((slot) => {
      const appId = slot.view.kind === 'run' ? slot.view.appId : ''
      const tier: DesktopSurfaceTier = runTiers.get(slot.id) ?? 'cold'
      return {
        slotId: slot.id,
        appId,
        tier,
        mount: liveMountsRef.current.get(slot.id) ?? null,
      }
    })
  }, [runSlots, runTiers, liveMountEpoch])

  const activateRunSlot = (slotId: string, appId: string) => {
    const view: DesktopSlotView = { kind: 'run', appId }
    setDesk((d) => ({
      focusId: slotId,
      slots: touchSlotFocus(d.slots, slotId),
    }))
    lastFocusKeyRef.current = desktopFocusViewKey(view)
    onFocusView(view)
  }

  /** Same 390:844 fit as run phones — not a wide desktop springboard. */
  const homePhoneFrame = useMemo(() => {
    if (stageSize.w <= 0 || stageSize.h <= 0) return null
    return maxFitDesktopPhoneFrame(stageSize.w, stageSize.h, 24)
  }, [stageSize.w, stageSize.h])

  const renderTrafficLights = (slot: DesktopSlot, index: number) => {
    const zoomed =
      slot.frame && stageSize.w > 0
        ? isDesktopFrameZoomed(slot.frame, stageSize.w, stageSize.h)
        : false
    return (
      <div
        className="mac-desktop-traffic"
        role="toolbar"
        aria-label={t('chrome.desktop.window.controls')}
        data-testid={`mac-desktop-traffic-${index}`}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="mac-desktop-traffic-btn is-close"
          aria-label={t('chrome.desktop.window.close')}
          data-testid={`mac-desktop-close-${index}`}
          onClick={(e) => {
            e.stopPropagation()
            closeSlot(slot)
          }}
        />
        <button
          type="button"
          className="mac-desktop-traffic-btn is-min"
          aria-label={t('chrome.desktop.window.minimize')}
          data-testid={`mac-desktop-min-${index}`}
          onClick={(e) => {
            e.stopPropagation()
            minimizeSlot(slot)
          }}
        />
        <button
          type="button"
          className={`mac-desktop-traffic-btn is-zoom${zoomed ? ' is-zoomed' : ''}`}
          aria-label={t('chrome.desktop.window.zoom')}
          data-testid={`mac-desktop-zoom-${index}`}
          onClick={(e) => {
            e.stopPropagation()
            zoomSlot(slot)
          }}
        />
      </div>
    )
  }

  return (
    <div
      ref={rootRef}
      className={`mac-desktop mac-desktop--dock-${placement}${
        phoneGridActive ? ' mac-desktop--run-grid' : ' mac-desktop--shell'
      }${hasRunRail ? ' mac-desktop--has-run-rail' : ''}${
        homePopInteractive ? ' mac-desktop--home-launcher' : ''
      }`}
      data-testid="mac-desktop"
      data-dock={placement}
      data-host-view={hostView}
      data-slot-count={slotCount}
      data-run-rail={hasRunRail ? '1' : '0'}
      data-home-launcher={homePopInteractive ? '1' : '0'}
      data-home-pop={homePopPhase}
      data-layout={phoneGridActive ? layoutMode : undefined}
      data-stage={phoneGridActive ? 'run-grid' : 'shell'}
    >
      <div
        ref={stageRef}
        className="mac-desktop-stage"
        data-testid="mac-desktop-stage"
        onDoubleClick={
          phoneGridActive ? onEmptyDesktopDoubleClick : undefined
        }
      >
        {phoneGridActive ? (
          <div
            className="mac-desktop-grid mac-desktop-canvas"
            data-testid="mac-desktop-canvas"
            onDoubleClick={onEmptyDesktopDoubleClick}
          >
            {slots
              .filter((slot) => slot.view.kind === 'run')
              .map((slot, i) => {
              const focused =
                slot.id === focusId &&
                !homeLauncherOpen &&
                !homePopBlocksRunFocus
              const frame = slot.frame
              const style = frame
                ? {
                    left: frame.x,
                    top: frame.y,
                    width: frame.w,
                    height: frame.h,
                    zIndex: focused ? 20 : 10 + i,
                  }
                : undefined
              const runTierForSlot = runTiers.get(slot.id) ?? 'cold'
              const cold = runTierForSlot === 'cold'
              const title =
                focused && activeAppTitle?.trim()
                  ? activeAppTitle.trim()
                  : slot.view.kind === 'run'
                    ? resolveRunApp?.(slot.view.appId)?.name?.trim() ||
                      slotLabel(slot.view)
                    : slotLabel(slot.view)
              return (
                <div
                  key={slot.id}
                  role={focused ? undefined : 'button'}
                  tabIndex={focused ? undefined : 0}
                  className={`mac-desktop-slot${focused ? ' is-focused' : ''}`}
                  data-testid={`mac-desktop-slot-${i}`}
                  data-slot-kind={slot.view.kind}
                  data-surface-tier={runTierForSlot}
                  data-manual={frame?.manual ? '1' : '0'}
                  style={style}
                  onClick={
                    focused
                      ? undefined
                      : () => {
                          selectSlot(slot.id)
                        }
                  }
                  onKeyDown={
                    focused
                      ? undefined
                      : (ev) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault()
                            selectSlot(slot.id)
                          }
                        }
                  }
                >
                  <div className="mac-desktop-phone">
                    <div
                      className={`mac-desktop-phone-chrome${
                        focused ? '' : ' mac-desktop-phone-chrome--park'
                      }`}
                      data-testid={`mac-desktop-drag-${i}`}
                      onPointerDown={(e) => onDragPointerDown(e, slot)}
                      onPointerMove={onDragPointerMove}
                      onPointerUp={onDragPointerUp}
                      onPointerCancel={onDragPointerUp}
                    >
                      {renderTrafficLights(slot, i)}
                      <span className="mac-desktop-phone-title">{title}</span>
                      {/* Always mount actions so the title does not shift on focus. */}
                      <div
                        className={`mac-desktop-chrome-actions${
                          focused ? '' : ' is-parked'
                        }`}
                        role="group"
                        aria-label={t('chrome.desktop.window.actions')}
                        aria-hidden={focused ? undefined : true}
                        inert={!focused ? true : undefined}
                      >
                        <button
                          type="button"
                          className="mac-desktop-chrome-action mac-desktop-chrome-action--icon"
                          aria-label={t('chrome.desktop.window.refresh')}
                          data-testid={`mac-desktop-reload-${i}`}
                          tabIndex={focused ? undefined : -1}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation()
                            if (!focused) return
                            reloadSlot(slot)
                          }}
                        >
                          <RefreshIcon size={16} />
                        </button>
                        <button
                          type="button"
                          className="mac-desktop-chrome-action mac-desktop-chrome-action--icon"
                          aria-label={t('chrome.desktop.window.edit')}
                          data-testid={`mac-desktop-edit-${i}`}
                          tabIndex={focused ? undefined : -1}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation()
                            if (!focused) return
                            editSlot(slot)
                          }}
                        >
                          <PencilEditIcon size={16} />
                        </button>
                      </div>
                    </div>
                    {cold ? (
                      <div
                        className="mac-desktop-phone-screen-off"
                        data-testid={`mac-desktop-screen-off-${i}`}
                        aria-label={t('chrome.desktop.window.screenOff')}
                      />
                    ) : (
                      <div
                        className="mac-desktop-phone-live"
                        data-testid={`mac-desktop-live-${i}`}
                        ref={liveMountRefFor(slot.id)}
                      />
                    )}
                  </div>
                </div>
              )
            })}
            {/*
              Keep the home live host mounted whenever the phone canvas is up
              (hidden while dismissed). Portaling only while the popup is open
              left homeLiveEl null on the first open frame and parked an empty
              phone; remounting also dropped the springboard.
            */}
            <div
              className={[
                'mac-desktop-home-launcher',
                homePopParked ? 'mac-desktop-home-launcher--parked' : '',
                homePopFromIcon ? 'mac-desktop-home-launcher--from-icon' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              data-testid="mac-desktop-home-launcher"
              data-open={homePopInteractive ? '1' : '0'}
              data-home-pop={homePopPhase}
              aria-hidden={!homePopInteractive}
              inert={!homePopInteractive ? true : undefined}
              style={
                {
                  ['--home-pop-closed-transform']: homePopClosedTf,
                } as CSSProperties
              }
            >
              {!homePopParked ? (
                <button
                  type="button"
                  className="mac-desktop-home-launcher-backdrop"
                  aria-label={t('chrome.desktop.homeLauncher.dismiss')}
                  data-testid="mac-desktop-home-launcher-backdrop"
                  onClick={closeHomeLauncher}
                />
              ) : null}
              <div
                ref={homePhoneRef}
                className="mac-desktop-phone mac-desktop-phone--home mac-desktop-home-launcher-phone"
                role={homePopInteractive ? 'dialog' : undefined}
                aria-modal={homePopInteractive ? true : undefined}
                aria-label={t('chrome.tab.home')}
                data-testid="mac-desktop-home-launcher-phone"
                style={
                  homePhoneFrame
                    ? {
                        width: homePhoneFrame.w,
                        height: homePhoneFrame.h,
                      }
                    : undefined
                }
                onTransitionEnd={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.propertyName !== 'transform') return
                  if (homePopPhase !== 'closing') return
                  setHomePopPhase('parked')
                }}
              >
                <div className="mac-desktop-phone-chrome">
                  <div
                    className="mac-desktop-traffic"
                    role="toolbar"
                    aria-label={t('chrome.desktop.window.controls')}
                  >
                    <button
                      type="button"
                      className="mac-desktop-traffic-btn is-close"
                      aria-label={t('chrome.desktop.window.close')}
                      data-testid="mac-desktop-home-launcher-close"
                      onClick={closeHomeLauncher}
                    />
                  </div>
                  <span className="mac-desktop-phone-title">
                    {t('chrome.tab.home')}
                  </span>
                </div>
                <div
                  className="mac-desktop-phone-live"
                  data-testid="mac-desktop-home-launcher-live"
                  ref={bindHomeLive}
                />
              </div>
            </div>
            {homeLiveEl
              ? createPortal(children, homeLiveEl)
              : (
                  <div
                    className="mac-desktop-host-tree-park"
                    hidden
                    aria-hidden="true"
                  >
                    {children}
                  </div>
                )}
            {renderRunSurface ? (
              <DesktopRunPool
                entries={runPoolEntries}
                renderRun={renderRunSurface}
              />
            ) : null}
          </div>
        ) : (
          <div className="mac-desktop-stage-full" data-testid="mac-desktop-shell">
            {children}
          </div>
        )}
      </div>
      <div className="mac-desktop-dock-slot">
        <LauncherDock
          showHome
          settingsBadge={settingsBadge}
          activeShellTab={
            homeLauncherOpen
              ? 'home'
              : hostView === 'project' ||
                  hostView === 'discover' ||
                  hostView === 'settings' ||
                  hostView === 'library' ||
                  hostView === 'home'
                ? hostView
                : null
          }
          onOpenSlot={(id) => {
            const view = shellViewFromDockId(id)
            if (!view) return
            if (view.kind === 'home' && homeLauncherOpen) {
              closeHomeLauncher()
              return
            }
            openShell(view)
          }}
        />
      </div>
      {hasRunRail ? (
        <div className="mac-desktop-run-rail-slot">
          <DesktopRunRail
            slots={slots}
            focusId={phoneGridActive ? focusId : ''}
            resolveRunApp={resolveRunApp}
            onActivate={activateRunSlot}
          />
        </div>
      ) : null}
    </div>
  )
}

/** Test helper: mutate focused slot view without opening a new cell. */
export function applyViewToFocusedSlot(
  slots: DesktopSlot[],
  focusId: string,
  view: DesktopSlotView,
): DesktopSlot[] {
  return navigateFocusedSlot(slots, focusId, view)
}
