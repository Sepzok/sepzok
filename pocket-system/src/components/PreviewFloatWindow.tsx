import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { isIosShell } from '../lib/platformShell.ts'
import { SurfaceMark } from './SurfaceMark.tsx'
import { Button } from './Button'
import { AiGeneratedBadge } from './chat/AiGeneratedBadge'
import { PreviewDeviceChrome, PreviewDeviceFrame } from './PreviewDeviceFrame'
import { usePreviewScan } from './usePreviewScan.ts'
import { pushOverlayBack } from '../lib/overlayBack.ts'
import { useT } from '../lib/i18n/react'
import { OVERLAY_NAV_RESERVE } from '../lib/studio/overlayInset.ts'
import {
  previewSceneVisualSize,
  shouldShowPreviewBezel,
  snapPreviewSceneScale,
} from '../lib/previewDevice.ts'
import {
  PREVIEW_BEZEL_CHROME_PX,
  PREVIEW_COMPOSER_RESERVE,
  PREVIEW_GUTTER_MIN,
  previewBezelVisualChrome,
  previewBezelVisualRadius,
  previewBezelVisualRing,
  previewChromeSize,
  attentionModeAfterContentAppears,
  clampPreviewFloatOrigin,
  defaultPipOrigin,
  getParkedPreviewTarget,
  getCreatePreviewPane,
  createPreviewStageLayoutOpts,
  inspectContentBox,
  inspectLayout,
  loadPreviewFloatStored,
  PREVIEW_TRIAL_HINT_HIDE_MS,
  dismissPreviewTrialHint,
  isPreviewTrialHintDismissed,
  computePreviewKeyboardTranslateY,
  latchCreateUnderlayHostSize,
  measurePreviewHostSize,
  type PreviewFocusInputRect,
  measureViewportHostSize,
  parkedPreviewComposerSlotId,
  pipChromeSize,
  pipVisualSize,
  previewFloatFillsHost,
  previewFloatSceneCss,
  previewOrientationCss,
  readDockInsetPx,
  resolvePreviewAttentionMode,
  savePreviewFloatStored,
  setOverlayPreviewRequested,
  subscribeParkedPreviewTargets,
  subscribeCreatePreviewPane,
  subscribePreviewOverlayCommand,
  takePreviewOverlayCommand,
  type PreviewAttentionMode,
  type PreviewPersistedMode,
} from '../lib/studio/previewFloat.ts'
import { STUDIO_PREVIEW_TRIAL_EVENT } from '../lib/studioAgentNative.ts'
import {
  PREVIEW_ORIGIN_SELECTOR,
  animatePreviewOrigin,
  cancelPreviewOriginMotion,
  registerPreviewOriginCollapse,
  rememberPreviewOriginFrom,
  type PreviewOriginMotionPhase,
} from '../lib/studio/previewOrigin.ts'

type CreatePreviewBind = {
  onBack: () => void
  onCollapse?: () => void
  fullscreen: boolean
  onFullscreenChange: (full: boolean) => void
}

export type PreviewRailActions = {
  onCapture?: () => void
  captureBusy?: boolean
  captureDisabled?: boolean
  onOpen?: () => void
  onPin?: () => void
  pinBusy?: boolean
  showPin?: boolean
  onPack?: () => void
  showPack?: boolean
  /** Controls contributed by studio packages; the host paints them after its own. */
  extra?: ReactNode[]
}

interface Props {
  appId?: string
  chromeHost: boolean
  landscape: boolean
  empty?: boolean
  showTrialHint?: boolean
  overlayPreview?: boolean
  createPreview?: CreatePreviewBind
  /** Create IM keeps this tree mounted but hidden; do not consume the origin play. */
  createSheet?: boolean
  /**
   * Scene lives in the base layer under the create sheet: render in place and
   * fill it, instead of portaling into the sheet's preview pane.
   */
  inlineScene?: boolean
  railActions?: PreviewRailActions
  overlays?: ReactNode
  /** Installed Android: phone chrome lives in the overlay WebView, not this isolate. */
  nativeIsolatePreview?: boolean
  /** Create test page is on screen. Caption hide timer starts from this, not mount. */
  createPreviewVisible?: boolean
  /** Native overlay caption; HTML on-glass is skipped when the isolate covers the slot. */
  onTrialHintChange?: (text: string | null, dismissLabel?: string | null) => void
  /** Hide the live isolate before origin motion; show it only after expand finishes. */
  onOriginMotionTick?: (phase: PreviewOriginMotionPhase) => void
  onAttentionChange?: (mode: PreviewAttentionMode) => void
  /** Fires when keyboard pan (`keyboardTranslateY`) changes. */
  onLayoutShift?: () => void
  children: ReactNode
}

export function ParkedComposerPortal({
  appId,
  active,
  children,
}: {
  appId: string
  active: boolean
  children: ReactNode
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!active) {
      setSlot(null)
      return
    }
    const sync = () => {
      setSlot(document.getElementById(parkedPreviewComposerSlotId(appId)))
    }
    sync()
    const obs = new MutationObserver(sync)
    obs.observe(document.body, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [active, appId])
  if (!active) return children
  if (!slot) return children
  return createPortal(children, slot)
}

export function PreviewFloatWindow({
  appId,
  chromeHost,
  landscape,
  empty = false,
  showTrialHint = false,
  overlayPreview = false,
  createPreview,
  createSheet = false,
  inlineScene = false,
  railActions,
  overlays,
  nativeIsolatePreview = false,
  createPreviewVisible = false,
  onTrialHintChange,
  onOriginMotionTick,
  onAttentionChange,
  onLayoutShift,
  children,
}: Props) {
  const t = useT()
  const hostRef = useRef<HTMLDivElement>(null)
  const emptyRef = useRef(empty)
  const persistTimer = useRef<number | null>(null)
  const floatElRef = useRef<HTMLDivElement>(null)
  const collapsingRef = useRef(false)
  const originInPlayedRef = useRef(false)
  const originMotionTickRef = useRef(onOriginMotionTick)
  originMotionTickRef.current = onOriginMotionTick
  const onTrialHintChangeRef = useRef(onTrialHintChange)
  onTrialHintChangeRef.current = onTrialHintChange
  const [sceneFrozen, setSceneFrozen] = useState(false)

  const createIm = Boolean(createPreview)
  const freezeLiveScene = useCallback(() => {
    if (createIm) return
    setSceneFrozen(true)
    floatElRef.current?.classList.add('is-origin-motion')
  }, [createIm])

  const thawLiveScene = useCallback(() => {
    setSceneFrozen(false)
    floatElRef.current?.classList.remove('is-origin-motion')
  }, [])

  const storedRef = useRef(loadPreviewFloatStored())
  const underlayHostLatchRef = useRef<number | null>(null)
  const [hostSize, setHostSize] = useState({ width: 390, height: 844 })
  const [measuredHostHeight, setMeasuredHostHeight] = useState(844)
  const [hostKeyboardOpen, setHostKeyboardOpen] = useState(false)
  const [focusRect, setFocusRect] = useState<PreviewFocusInputRect | null>(null)
  const [dockInset, setDockInset] = useState(0)
  const [portalTick, setPortalTick] = useState(0)
  const [attention, setAttention] = useState<PreviewAttentionMode>(() => {
    if (empty) return 'collapsed'
    if (overlayPreview) return 'inspect'
    if (createPreview) return 'inspect'
    return resolvePreviewAttentionMode({ empty: false, stored: storedRef.current })
  })
  const [origin, setOrigin] = useState({ left: 16, top: 16 })
  const [stageTrialHintOpen, setStageTrialHintOpen] = useState(true)
  const [trialHintDismissed, setTrialHintDismissed] = useState(() =>
    isPreviewTrialHintDismissed(appId),
  )
  const [trialCaptionSeen, setTrialCaptionSeen] = useState(false)
  const trialHintDismissedRef = useRef(trialHintDismissed)
  trialHintDismissedRef.current = trialHintDismissed

  const dismissTrialHint = useCallback(() => {
    trialHintDismissedRef.current = true
    dismissPreviewTrialHint(appId)
    setTrialHintDismissed(true)
    setStageTrialHintOpen(false)
    onTrialHintChangeRef.current?.(null, null)
  }, [appId])

  useEffect(() => {
    const dismissed = isPreviewTrialHintDismissed(appId)
    trialHintDismissedRef.current = dismissed
    setTrialHintDismissed(dismissed)
    setStageTrialHintOpen(!dismissed)
  }, [appId])

  const showBezel = shouldShowPreviewBezel({
    chromeHost,
  })
  const scanBuild = usePreviewScan({
    enabled: createIm && !overlayPreview,
    native: nativeIsolatePreview,
  })
  /** Create run mode sets createPreview.fullscreen; overlay/run pages use !chromeHost. */
  const isFullscreen = previewFloatFillsHost({
    fullscreen: createPreview?.fullscreen,
    chromeHost,
    inlineScene,
  })
  /** Underlay / run fill the host; framed preview keeps a fixed phone scene. */
  const css = previewFloatSceneCss({
    fillHost: isFullscreen,
    landscape,
    host: hostSize,
  })
  void portalTick
  const createPane =
    createIm && !overlayPreview && !inlineScene ? getCreatePreviewPane() : null
  const createStageLive = createIm && createPreviewVisible
  const showTrialCaption =
    showTrialHint &&
    !trialHintDismissed &&
    (createStageLive || attention !== 'collapsed') &&
    (!createIm || createPreviewVisible)
  const showHostTrialHint = showTrialCaption && !isFullscreen
  const showDeskTrialHint = showHostTrialHint && (!createIm || stageTrialHintOpen)
  const trialHint = showTrialCaption ? (
    <div
      className={`preview-trial-hint preview-float-trial-hint${
        createIm ? ' is-stage-below' : ''
      }`}
      role="status"
    >
      <span className="preview-float-trial-hint-text">
        {t('studio.preview.trialHint')}
      </span>
      <button
        type="button"
        className="preview-float-trial-hint-dismiss"
        aria-label={t('chrome.common.close')}
        onPointerDown={(event) => {
          event.preventDefault()
          event.stopPropagation()
        }}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          dismissTrialHint()
        }}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  ) : null
  useEffect(() => {
    if (!showTrialCaption) return
    setTrialCaptionSeen(true)
  }, [showTrialCaption])
  const nativeTrialText =
    showDeskTrialHint && createIm && nativeIsolatePreview
      ? t('studio.preview.trialHint')
      : null
  const nativeTrialDismiss =
    nativeTrialText != null ? t('chrome.common.close') : null
  useEffect(() => {
    onTrialHintChangeRef.current?.(nativeTrialText, nativeTrialDismiss)
  }, [nativeTrialText, nativeTrialDismiss])
  useEffect(() => {
    if (!nativeIsolatePreview) return
    const onTrial = (event: Event) => {
      const detail = (event as CustomEvent<{ type?: string }>).detail
      if (detail?.type === 'dismissed') dismissTrialHint()
    }
    window.addEventListener(STUDIO_PREVIEW_TRIAL_EVENT, onTrial)
    return () => window.removeEventListener(STUDIO_PREVIEW_TRIAL_EVENT, onTrial)
  }, [dismissTrialHint, nativeIsolatePreview])
  useEffect(() => {
    if (!createIm) {
      setStageTrialHintOpen(true)
      return
    }
    if (!showHostTrialHint || trialHintDismissedRef.current) return
    setStageTrialHintOpen(true)
    const node = floatElRef.current
    if (!node || typeof IntersectionObserver !== 'function') {
      const timer = window.setTimeout(() => {
        if (!trialHintDismissedRef.current) setStageTrialHintOpen(false)
      }, PREVIEW_TRIAL_HINT_HIDE_MS)
      return () => window.clearTimeout(timer)
    }
    let hideTimer: number | null = null
    const io = new IntersectionObserver((entries) => {
      if (trialHintDismissedRef.current) return
      const onScreen = entries.some(
        (entry) => entry.isIntersecting && entry.intersectionRatio > 0,
      )
      if (!onScreen) {
        if (hideTimer != null) {
          window.clearTimeout(hideTimer)
          hideTimer = null
        }
        setStageTrialHintOpen(true)
        return
      }
      if (hideTimer != null) return
      hideTimer = window.setTimeout(() => {
        if (!trialHintDismissedRef.current) setStageTrialHintOpen(false)
      }, PREVIEW_TRIAL_HINT_HIDE_MS)
    }, { threshold: 0.15 })
    io.observe(node)
    return () => {
      io.disconnect()
      if (hideTimer != null) window.clearTimeout(hideTimer)
    }
  }, [appId, createIm, showHostTrialHint])
  const pipVisual = pipVisualSize(css)
  const pipScale = pipVisual.width / Math.max(1, css.width)
  const pipBezel = showBezel ? previewBezelVisualChrome(pipScale) : 0
  const pipOuter = pipChromeSize(pipVisual, pipBezel)
  const inspectDock = overlayPreview
    ? OVERLAY_NAV_RESERVE
    : createIm
      ? 0
      : dockInset
  const inspectComposer =
    overlayPreview && attention === 'inspect' && !isFullscreen
      ? PREVIEW_COMPOSER_RESERVE
      : 0
  const inspectBezelLogical = showBezel ? PREVIEW_BEZEL_CHROME_PX : 0
  const inspect = inspectLayout(
    css,
    hostSize,
    inspectDock,
    createIm
      ? createPreviewStageLayoutOpts(inspectBezelLogical)
      : {
          composerReserve: inspectComposer,
          bezelChrome: inspectBezelLogical,
        },
  )
  const inspectBezel = showBezel ? previewBezelVisualChrome(inspect.scale) : 0
  const inspectContent = inspectContentBox(inspect, {
    composerReserve: inspectComposer,
    bezelChrome: inspectBezel,
  })
  const portalTarget =
    overlayPreview && appId ? getParkedPreviewTarget(appId) : null

  const setAttentionMode = useCallback(
    (next: PreviewAttentionMode) => {
      const mode = next === 'pip' ? 'inspect' : next
      setAttention(mode)
      onAttentionChange?.(mode)
    },
    [onAttentionChange],
  )

  // The edit binding has new callbacks on every keystroke. Observe only
  // geometry changes, otherwise each key reattaches observers and schedules
  // nested host and origin updates even when the preview did not move.
  const updateHostSize = useCallback((next: typeof hostSize) => {
    setHostSize((prev) =>
      prev.width === next.width && prev.height === next.height ? prev : next,
    )
  }, [])

  const syncHost = useCallback(() => {
    const keyboardOpen =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('keyboard-open')
    setHostKeyboardOpen(keyboardOpen)
    if (overlayPreview) {
      underlayHostLatchRef.current = null
      const nextHost = measureViewportHostSize()
      setMeasuredHostHeight(nextHost.height)
      updateHostSize(nextHost)
      setDockInset(OVERLAY_NAV_RESERVE)
      return { host: nextHost, dock: OVERLAY_NAV_RESERVE }
    }
    const el = hostRef.current
    const measured = measurePreviewHostSize(el)
    setMeasuredHostHeight(measured.height)
    // fillHost reports scene CSS = host size (scale 1). Latch is only for
    // framed contain-fit; enabling it on fillHost leaves a blank after IME.
    const latched = latchCreateUnderlayHostSize({
      measured,
      latchedHeight: underlayHostLatchRef.current,
      keyboardOpen,
      enabled: createIm && !isFullscreen,
    })
    underlayHostLatchRef.current = latched.latchedHeight
    const nextHost = latched.host
    const nextDock = readDockInsetPx(el)
    updateHostSize(nextHost)
    setDockInset(nextDock)
    return { host: nextHost, dock: nextDock }
  }, [overlayPreview, createIm, isFullscreen, updateHostSize])

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const d = event.data as {
        source?: string
        type?: string
        open?: boolean
        rect?: { top?: number; bottom?: number; height?: number }
      }
      if (d?.source !== 'sepzok-preview' || d.type !== 'focus-input') return
      if (d.open === true && d.rect) {
        const { top, bottom, height } = d.rect
        if (
          Number.isFinite(top) &&
          Number.isFinite(bottom)
        ) {
          setFocusRect({ top: top!, bottom: bottom!, height })
        }
      } else if (d.open === false) {
        setFocusRect(null)
      }
    }
    const onNativeFocus = (event: Event) => {
      const detail = (event as CustomEvent<{
        open?: boolean
        rect?: { top?: number; bottom?: number; height?: number }
      }>).detail
      if (detail?.open === true && detail.rect) {
        const { top, bottom, height } = detail.rect
        if (Number.isFinite(top) && Number.isFinite(bottom)) {
          setFocusRect({ top: top!, bottom: bottom!, height })
        }
      } else if (detail?.open === false) {
        setFocusRect(null)
      }
    }
    window.addEventListener('message', onMessage)
    window.addEventListener('sepzok-preview-focus-input', onNativeFocus)
    return () => {
      window.removeEventListener('message', onMessage)
      window.removeEventListener('sepzok-preview-focus-input', onNativeFocus)
    }
  }, [])

  useEffect(() => {
    if (!hostKeyboardOpen) setFocusRect(null)
  }, [hostKeyboardOpen])

  useLayoutEffect(() => {
    const { host, dock } = syncHost()
    const stored = storedRef.current
    const pipCss = previewOrientationCss(landscape)
    const visual = pipVisualSize(pipCss)
    const scale = visual.width / Math.max(1, pipCss.width)
    const outer = pipChromeSize(
      visual,
      shouldShowPreviewBezel({
        chromeHost,
      }) ? previewBezelVisualChrome(scale) : 0,
    )
    const corner = overlayPreview ? 'end-start' : 'end-end'
    if (!overlayPreview && (stored.left !== 16 || stored.top !== 16)) {
      setOrigin(
        clampPreviewFloatOrigin(
          { left: stored.left, top: stored.top, width: outer.width, height: outer.height },
          host,
          dock,
        ),
      )
    } else {
      setOrigin(defaultPipOrigin(outer, host, dock, { corner }))
    }
    // First paint only for pip origin from storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlayPreview])

  useEffect(() => {
    const el = hostRef.current
    if (overlayPreview) {
      const onResize = () => {
        syncHost()
      }
      window.addEventListener('resize', onResize)
      syncHost()
      return () => window.removeEventListener('resize', onResize)
    }
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      syncHost()
    })
    ro.observe(el)
    const root = document.documentElement
    const imeObs = new MutationObserver(() => {
      syncHost()
    })
    imeObs.observe(root, { attributes: true, attributeFilter: ['class', 'style'] })
    syncHost()
    return () => {
      ro.disconnect()
      imeObs.disconnect()
    }
  }, [overlayPreview, createPane, syncHost])

  useEffect(() => {
    const unparked = subscribeParkedPreviewTargets(() =>
      setPortalTick((n) => n + 1),
    )
    const uncreate = subscribeCreatePreviewPane(() =>
      setPortalTick((n) => n + 1),
    )
    return () => {
      unparked()
      uncreate()
    }
  }, [])

  useEffect(() => {
    onAttentionChange?.(attention)
  }, [attention, onAttentionChange])

  useEffect(() => {
    if (empty && !createStageLive) {
      setAttentionMode('collapsed')
    } else if (emptyRef.current) {
      setAttentionMode(
        overlayPreview || createIm
          ? 'inspect'
          : attentionModeAfterContentAppears(),
      )
    }
    emptyRef.current = empty
  }, [createIm, createStageLive, empty, overlayPreview, setAttentionMode])

  useEffect(() => {
    if ((createStageLive || (createIm && !empty)) && attention !== 'inspect') {
      setAttentionMode('inspect')
    }
  }, [attention, createIm, createStageLive, empty, setAttentionMode])

  useEffect(() => {
    if (!createIm) return
    cancelPreviewOriginMotion(floatElRef.current)
    thawLiveScene()
  }, [createIm, thawLiveScene])

  const overlayPreviewRef = useRef(overlayPreview)
  useEffect(() => {
    if (overlayPreview && !overlayPreviewRef.current && !empty) {
      setAttentionMode('inspect')
    }
    overlayPreviewRef.current = overlayPreview
  }, [empty, overlayPreview, setAttentionMode])

  useEffect(() => {
    if (!appId) return
    return subscribePreviewOverlayCommand(() => {
      const cmd = takePreviewOverlayCommand(appId)
      if (!cmd || empty) return
      setAttentionMode('inspect')
    })
  }, [appId, empty, setAttentionMode])

  useEffect(() => {
    setOrigin((prev) =>
      clampPreviewFloatOrigin(
        { left: prev.left, top: prev.top, width: pipOuter.width, height: pipOuter.height },
        hostSize,
        overlayPreview ? OVERLAY_NAV_RESERVE : dockInset,
      ),
    )
  }, [pipOuter.width, pipOuter.height, hostSize, dockInset, overlayPreview])

  useEffect(() => {
    if (createIm || overlayPreview) return
    if (!chromeHost) return
    if (persistTimer.current) window.clearTimeout(persistTimer.current)
    persistTimer.current = window.setTimeout(() => {
      const persistMode: PreviewPersistedMode = 'inspect'
      const row = {
        v: 2 as const,
        mode: persistMode,
        fullscreenFromInspect: false,
        left: origin.left,
        top: origin.top,
      }
      storedRef.current = row
      savePreviewFloatStored(row)
    }, 200)
    return () => {
      if (persistTimer.current) window.clearTimeout(persistTimer.current)
    }
  }, [chromeHost, attention, isFullscreen, origin.left, origin.top, createIm, overlayPreview])

  useEffect(() => {
    if (!overlayPreview || isFullscreen || !appId) return
    return pushOverlayBack(() => {
      setOverlayPreviewRequested(appId, false)
      return true
    }, 'overlay-preview', { occludeNativePreview: false })
  }, [appId, isFullscreen, overlayPreview])

  useLayoutEffect(() => {
    if (createSheet && !createIm) {
      originInPlayedRef.current = false
      cancelPreviewOriginMotion(floatElRef.current)
      thawLiveScene()
      return
    }
    if (createIm) {
      originInPlayedRef.current = true
      cancelPreviewOriginMotion(floatElRef.current)
      thawLiveScene()
      if (!collapsingRef.current) originMotionTickRef.current?.('show')
      return
    }
    if (attention !== 'inspect' || !chromeHost || isFullscreen || overlayPreview) {
      originInPlayedRef.current = false
      if (attention === 'collapsed') {
        cancelPreviewOriginMotion(floatElRef.current)
      }
      if (attention === 'inspect' && !collapsingRef.current) {
        thawLiveScene()
        originMotionTickRef.current?.('show')
      }
      return
    }
    if (originInPlayedRef.current) return
    originInPlayedRef.current = true
    freezeLiveScene()
    void animatePreviewOrigin(floatElRef.current, 'in', (phase) => {
      if (phase === 'hide') originMotionTickRef.current?.('hide')
      if (phase === 'show') {
        thawLiveScene()
        originMotionTickRef.current?.('show')
      }
    })
  }, [
    attention,
    chromeHost,
    createIm,
    createPane,
    createSheet,
    freezeLiveScene,
    isFullscreen,
    overlayPreview,
    thawLiveScene,
  ])

  const goInspect = () => {
    if (empty) return
    originInPlayedRef.current = false
    if (!createIm) freezeLiveScene()
    setAttentionMode('inspect')
  }

  const finishCollapse = useCallback(() => {
    collapsingRef.current = false
    if (overlayPreview && appId) {
      setOverlayPreviewRequested(appId, false)
      return
    }
    if (createPreview) {
      if (createPreview.onCollapse) createPreview.onCollapse()
      else createPreview.onBack()
      return
    }
    setAttentionMode('collapsed')
  }, [appId, createPreview, overlayPreview, setAttentionMode])

  const goCollapse = useCallback(() => {
    if (collapsingRef.current) return
    if (createIm) {
      finishCollapse()
      return
    }
    collapsingRef.current = true
    freezeLiveScene()
    rememberPreviewOriginFrom(
      typeof document === 'undefined'
        ? null
        : document.querySelector(PREVIEW_ORIGIN_SELECTOR),
    )
    void animatePreviewOrigin(floatElRef.current, 'out', (phase) => {
      if (phase === 'hide') originMotionTickRef.current?.('hide')
    }).then(finishCollapse)
  }, [createIm, finishCollapse, freezeLiveScene])

  useEffect(() => () => cancelPreviewOriginMotion(floatElRef.current), [])

  useEffect(() => registerPreviewOriginCollapse(goCollapse), [goCollapse])

  const fillScale = Math.min(
    hostSize.width / Math.max(1, css.width),
    Math.max(1, hostSize.height) / Math.max(1, css.height),
  )
  const stageScale = snapPreviewSceneScale(
    css,
    !chromeHost || isFullscreen
      ? fillScale
      : attention === 'inspect'
        ? inspect.scale
        : pipVisual.width / Math.max(1, css.width),
  )
  const stageVisual = previewSceneVisualSize(css, stageScale)
  const framedBezel =
    chromeHost && !isFullscreen && showBezel
      ? attention === 'pip'
        ? pipBezel
        : inspectBezel
      : 0
  const stageChrome =
    framedBezel > 0 ? previewChromeSize(stageVisual, framedBezel) : stageVisual

  const fillHost = previewFloatFillsHost({
    fullscreen: createPreview?.fullscreen,
    chromeHost,
    inlineScene,
  })
  const keyboardTranslateY = computePreviewKeyboardTranslateY({
    keyboardOpen: hostKeyboardOpen,
    enabled: Boolean(createPreview) && !fillHost && !overlayPreview,
    measuredHeight: measuredHostHeight,
    hostHeight: hostSize.height,
    stageTop: inspectContent.top + framedBezel,
    stageScale,
    focusRect,
  })

  const onLayoutShiftRef = useRef(onLayoutShift)
  onLayoutShiftRef.current = onLayoutShift
  const prevKeyboardTranslateYRef = useRef(keyboardTranslateY)

  useLayoutEffect(() => {
    if (prevKeyboardTranslateYRef.current === keyboardTranslateY) return
    prevKeyboardTranslateYRef.current = keyboardTranslateY
    onLayoutShiftRef.current?.()
  }, [keyboardTranslateY])

  const rail = () => (
    <div
      className="preview-float-rail"
      role="toolbar"
      aria-label={t('studio.preview.title.app')}
      data-pocket-studio-chrome="true"
    >
      <Button
        size="sm"
        className="preview-float-rail-btn"
        aria-label={t('studio.preview.collapse')}
        title={t('studio.preview.collapse')}
        onClick={goCollapse}
      >
        {t('studio.preview.collapse')}
      </Button>
      {railActions?.onCapture ? (
        <Button
          size="sm"
          className="preview-float-rail-btn"
          aria-label={t('studio.rail.capture')}
          title={t('studio.rail.capture')}
          disabled={railActions.captureDisabled}
          onClick={railActions.onCapture}
        >
          {t('studio.rail.capture')}
        </Button>
      ) : null}
      {railActions?.onOpen ? (
        <Button
          size="sm"
          className="preview-float-rail-btn"
          aria-label={t('studio.preview.openApp.hint')}
          title={t('studio.preview.openApp.hint')}
          onClick={railActions.onOpen}
        >
          {t('studio.preview.openApp')}
        </Button>
      ) : null}
      {railActions?.showPin && railActions.onPin ? (
        <Button
          size="sm"
          className="preview-float-rail-btn"
          aria-label={t('studio.preview.pinHome.hint')}
          title={t('studio.preview.pinHome.hint')}
          disabled={railActions.pinBusy}
          onClick={railActions.onPin}
        >
          {t('studio.preview.pinHome')}
        </Button>
      ) : null}
      {railActions?.showPack && railActions.onPack ? (
        <Button
          size="sm"
          className="preview-float-rail-btn"
          aria-label={t('studio.preview.packApp.hint')}
          title={t('studio.preview.packApp.hint')}
          onClick={railActions.onPack}
        >
          {t('studio.preview.packApp')}
        </Button>
      ) : null}
      {railActions?.extra}
    </div>
  )

  const stage = (
    <div
      className="preview-float-stage"
      style={
        !chromeHost || isFullscreen
          ? undefined
          : { width: stageChrome.width, height: stageChrome.height }
      }
    >
      <div
        className={`preview-float-scene-wrap${
          framedBezel > 0 ? ' is-bezel-host' : ''
        }${nativeIsolatePreview ? ' is-native-slot' : ''}`}
        style={{
          width: framedBezel > 0 ? stageVisual.width : stageChrome.width,
          height: framedBezel > 0 ? stageVisual.height : stageChrome.height,
          ...(framedBezel > 0
            ? {
                ['--preview-bezel-visual-radius' as string]: `${previewBezelVisualRadius(stageScale)}px`,
                ['--preview-bezel-visual-ring' as string]: `${previewBezelVisualRing(stageScale)}px`,
                ['--preview-device-scale' as string]: String(stageScale),
              }
            : {}),
        }}
      >
        {framedBezel > 0 && !nativeIsolatePreview ? (
          <PreviewDeviceChrome island />
        ) : null}
        <div
          className="preview-float-screen"
          data-scan={scanBuild === '3' ? undefined : scanBuild}
          data-scan-native={
            scanBuild !== '3' && nativeIsolatePreview ? '1' : undefined
          }
          style={
            {
              ['--scan-scale' as string]: String(
                Math.min(4, Math.max(0.5, css.width / 190)),
              ),
            } as CSSProperties
          }
        >
          {createIm && !inlineScene && !nativeIsolatePreview ? (
            <SurfaceMark kind="test" />
          ) : null}
          {scanBuild !== '3' && !nativeIsolatePreview ? (
            <div
              className="preview-scan-layer"
              data-testid="preview-scan-layer"
              aria-hidden="true"
            />
          ) : null}
          {/*
            preview-web-native-parity — installed Android uses the native overlay
            (StudioLivePreviewFrame), not PreviewDeviceFrame below. Dual-path
            contracts (safe insets, scan reveal, …): src/lib/studio/previewWebNativeParity.ts
          */}
          {nativeIsolatePreview ? (
            <div className="preview-float-scene preview-float-scene-native">
              {children}
              {overlays}
            </div>
          ) : (
            <div
              className="preview-float-scene"
              style={{
                width: css.width,
                height: css.height,
                // WebKit applies zoom again inside the iframe. Its proprietary
                // nbsp-mode distinguishes desktop and mobile WebKit from Blink.
                ...(isIosShell() || CSS.supports('-webkit-nbsp-mode: space')
                  ? { transform: `scale(${stageScale})` }
                  : { zoom: stageScale }),
              }}
            >
              <PreviewDeviceFrame
                width={css.width}
                height={css.height}
                bezel={false}
                framed={framedBezel > 0}
              >
                {children}
                {overlays}
              </PreviewDeviceFrame>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  const floatClass = [
    'preview-float',
    !chromeHost || isFullscreen ? 'is-full' : '',
    chromeHost && !isFullscreen && attention === 'pip' ? 'is-pip' : '',
    chromeHost && !isFullscreen && attention === 'inspect' ? 'is-inspect' : '',
    chromeHost && !isFullscreen && attention === 'inspect'
      ? inspect.gutter === 'end'
        ? 'is-gutter-end'
        : inspect.gutter === 'bottom'
          ? 'is-gutter-bottom'
          : 'is-stage'
      : '',
    createIm ? 'is-create-stage' : '',
    overlayPreview ? 'is-overlay' : '',
    sceneFrozen ? 'is-origin-motion' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const floatStyle =
    chromeHost && !isFullscreen && attention === 'pip'
      ? {
            left: origin.left,
            top: origin.top,
            width: pipOuter.width,
            height: pipOuter.height,
          }
      : chromeHost && !isFullscreen && attention === 'inspect'
        ? {
            left: inspectContent.left,
            top: inspectContent.top,
            width: inspectContent.width,
            height: inspectContent.height,
            ...(keyboardTranslateY !== 0
              ? { transform: `translateY(${keyboardTranslateY}px)` }
              : {}),
          }
        : undefined

  const railStyle =
    chromeHost && !isFullscreen && attention === 'inspect'
      ? inspect.gutter === 'end'
        ? { width: Math.max(PREVIEW_GUTTER_MIN, inspect.leftoverW) }
        : { height: Math.max(PREVIEW_GUTTER_MIN, inspect.leftoverH) }
      : undefined

  const originBtn =
    chromeHost && !overlayPreview && !createIm ? (
      <Button
        size="sm"
        variant="default"
        className="preview-float-collapsed"
        data-preview-origin=""
        aria-pressed={attention === 'inspect'}
        disabled={empty}
        onClick={(event) => {
          if (empty) return
          rememberPreviewOriginFrom(event.currentTarget)
          if (attention === 'inspect') goCollapse()
          else goInspect()
        }}
      >
        {t('studio.preview.open')}
      </Button>
    ) : null

  const floatNode = (
    <>
      {originBtn}
      <div
        ref={floatElRef}
        className={floatClass}
        hidden={attention === 'collapsed' && !createIm}
        data-trial-shown={trialCaptionSeen ? '1' : undefined}
        style={floatStyle}
      >
        {isFullscreen ? trialHint : null}
        {stage}
        {chromeHost && attention === 'inspect' && !isFullscreen
          ? createIm
            ? null
            : (
                <div className="preview-float-rail-slot" style={railStyle}>
                  {rail()}
                </div>
              )
          : null}
        {overlayPreview && attention === 'inspect' && !isFullscreen && appId ? (
          <div
            className="preview-float-composer"
            id={parkedPreviewComposerSlotId(appId)}
            data-preview-composer-slot={appId}
          />
        ) : null}
      </div>
      {/* Create test tip stays outside scene-wrap so the glass keeps pointer events. */}
      {showDeskTrialHint && createIm && !nativeIsolatePreview ? trialHint : null}
      {showDeskTrialHint && !createIm ? trialHint : null}
    </>
  )

  const hostNode = (
    <div
      className={`preview-float-host${createIm ? ' is-create-stage' : ''}`}
      data-create-run={createIm && isFullscreen && !overlayPreview ? 'true' : undefined}
      ref={hostRef}
    >
      {/* Explicit AIGC label on the host chrome, beside the preview float (not inside the light app). */}
      {createIm ? <AiGeneratedBadge className="preview-float-aigc" /> : null}
      {portalTarget ? createPortal(floatNode, portalTarget) : floatNode}
    </div>
  )
  return createPane ? createPortal(hostNode, createPane) : hostNode
}
