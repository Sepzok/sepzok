import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { HostBridgeHandlers } from './RunnerFrame'
import { RunnerFrame } from './RunnerFrame'
import { PreviewFloatWindow, type PreviewRailActions } from './PreviewFloatWindow'
import type { AppFileMap, PocketApp, RuntimeErrorPayload } from '../types'
import { normalizePreferredOrientation } from '../lib/exportImport'
import { shouldShowPreviewDeviceChrome } from '../lib/previewDevice.ts'
import {
  previewFloatFillsHost,
  previewFloatSceneCss,
} from '../lib/studio/previewFloat.ts'
import { isEmptyStarterApp } from '../lib/studio/emptyStarter.ts'
import type { PreviewAttentionMode } from '../lib/studio/previewFloat.ts'
import type { PreferredOrientation } from '../types'
import { t } from '../lib/i18n/runtime.ts'
import {
  STUDIO_PREVIEW_RAIN_EVENT,
  studioAgentPreviewHide,
  studioAgentPreviewRain,
  studioAgentPreviewShow,
} from '../lib/studioAgentNative.ts'
import {
  useNativePreviewProbes,
  usePreviewProbeScripts,
} from '../lib/studio/usePreviewProbes.ts'
import { readNativePreviewSlot } from '../lib/studio/nativePreviewSlot.ts'
import {
  overlayOccludesNativePreview,
  subscribeOverlayBack,
} from '../lib/overlayBack.ts'
import { previewStorageAppId } from '../lib/studio/previewStorage.ts'
import {
  createPreviewSlotInPager,
  isCreatePagerMoving,
  subscribeCreatePagerMoving,
} from '../lib/studio/createPagerMotion.ts'

function useChromeHost(): boolean {
  const [show, setShow] = useState(() => shouldShowPreviewDeviceChrome())
  useEffect(() => {
    const apply = () => setShow(shouldShowPreviewDeviceChrome())
    apply()
    window.addEventListener('resize', apply)
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: none) and (pointer: coarse)')
        : null
    mq?.addEventListener('change', apply)
    return () => {
      window.removeEventListener('resize', apply)
      mq?.removeEventListener('change', apply)
    }
  }, [])
  return show
}

export type PreviewCreateBind = {
  onBack: () => void
  onCollapse?: () => void
  fullscreen: boolean
  onFullscreenChange: (full: boolean) => void
}

interface Props {
  files: AppFileMap
  entry: string
  reloadToken: number
  appId: string
  onErrors: (errors: RuntimeErrorPayload[]) => void
  /** Skin/home Studio: enable stub host bridge so createSepzokHostClient works. */
  hostBridge?: boolean
  hostHandlers?: HostBridgeHandlers
  /** Ordinary apps in edit/use: same bridges as workbench run. */
  capabilityBridge?: boolean
  shareBridge?: boolean
  portsBridge?: boolean
  lanBridge?: boolean
  /** Same derive path as RunView so requestedCapabilities inject media/motion. */
  lightAppBridgeSource?: Pick<
    PocketApp,
    | 'files'
    | 'requestedCapabilities'
    | 'ports'
    | 'acceptShare'
    | 'acceptKeyboard'
    | 'pairRole'
  >
  onPortPicker?: Parameters<typeof RunnerFrame>[0]['onPortPicker']
  onAppPatched?: (appId: string) => void
  title?: string
  className?: string
  visible?: boolean
  preferredOrientation?: PreferredOrientation | null
  overlays?: ReactNode
  nativeRain?: {
    source: string
    variant: 'cover' | 'ghost'
    persist?: boolean
    active?: boolean
  } | null
  onNativeRainExhausted?: () => void
  createPreview?: PreviewCreateBind
  createSheet?: boolean
  /** Base-layer scene under the create sheet (see PreviewFloatWindow). */
  inlineScene?: boolean
  railActions?: PreviewRailActions
  empty?: boolean
  overlayPreview?: boolean
  nativeIsolatePreview?: boolean
  /** Create test page is the current surface. Caption timer starts here. */
  createPreviewVisible?: boolean
  /** Hide the native overlay only; keep the web iframe mounted. */
  occludedByHost?: boolean
  onAttentionChange?: (mode: PreviewAttentionMode) => void
  /** Replace the iframe runner (Studio voxel island). */
  stage?: ReactNode
  /** Live app storage (RunView); default preview uses `::preview` namespace. */
  storageMode?: 'live' | 'preview'
  /** When false, skip live-frame / IME ownership (peek under create sheet). */
  runnerBridgeActive?: boolean
  /** Device skeleton only — no RunnerFrame (empty create peek). */
  runnerSuppressed?: boolean
  hostWritesFrozen?: boolean
}

/** Studio / app surface preview host. */
export function PreviewFrame({
  files,
  entry,
  reloadToken,
  appId,
  onErrors,
  hostBridge = false,
  hostHandlers,
  capabilityBridge = false,
  shareBridge = false,
  portsBridge = false,
  lanBridge = false,
  lightAppBridgeSource,
  onPortPicker,
  onAppPatched,
  title,
  className = 'preview-frame',
  visible = true,
  preferredOrientation,
  overlays,
  nativeRain = null,
  onNativeRainExhausted,
  createPreview,
  createSheet = false,
  inlineScene = false,
  railActions,
  empty,
  overlayPreview,
  nativeIsolatePreview = false,
  createPreviewVisible = false,
  occludedByHost = false,
  onAttentionChange,
  stage,
  storageMode = 'preview',
  runnerBridgeActive = true,
  runnerSuppressed = false,
  hostWritesFrozen = false,
}: Props) {
  const chromeHost = useChromeHost()
  const overlayOccludesPreview = useSyncExternalStore(
    subscribeOverlayBack,
    overlayOccludesNativePreview,
    overlayOccludesNativePreview,
  )
  const hideNativePreview = !visible || occludedByHost || overlayOccludesPreview
  const landscape =
    normalizePreferredOrientation(preferredOrientation) === 'landscape'
  const emptyStarter = empty ?? isEmptyStarterApp(files)
  const trialPreview =
    storageMode === 'preview' && Boolean(appId) && !hostBridge
  const nativeSlotRef = useRef<HTMLDivElement>(null)
  const slotObserverRef = useRef<ResizeObserver | null>(null)
  const sendNativeSlotRef = useRef<() => void>(() => {})
  const onNativeSlot = useCallback((node: HTMLDivElement | null) => {
    nativeSlotRef.current = node
    const ro = slotObserverRef.current
    ro?.disconnect()
    if (node && ro) ro.observe(node)
    sendNativeSlotRef.current()
  }, [])
  const originMotionFrozenRef = useRef(false)
  const probeScripts = usePreviewProbeScripts(trialPreview && !nativeIsolatePreview)
  useNativePreviewProbes(trialPreview && nativeIsolatePreview)
  const trialHintRef = useRef<string | null>(null)
  const trialHintDismissRef = useRef<string | null>(null)

  useEffect(() => {
    if (!nativeIsolatePreview) return
    if (hideNativePreview) {
      sendNativeSlotRef.current = () => {}
      studioAgentPreviewHide()
      return
    }
    const send = () => {
      if (originMotionFrozenRef.current || isCreatePagerMoving()) {
        studioAgentPreviewHide()
        return
      }
      const node = nativeSlotRef.current
      const slot = node
        ? readNativePreviewSlot(node, {
            width: window.innerWidth,
            height: window.innerHeight,
          })
        : null
      const pager = node?.closest('.studio-create-stage')
      if (
        !slot ||
        (pager instanceof HTMLElement &&
          !createPreviewSlotInPager(slot, pager.getBoundingClientRect()))
      ) {
        studioAgentPreviewHide()
        return
      }
      const fillHost = previewFloatFillsHost({
        fullscreen: createPreview?.fullscreen,
        chromeHost,
        inlineScene,
      })
      const css = previewFloatSceneCss({
        fillHost,
        landscape,
        host: { width: slot.width, height: slot.height },
      })
      studioAgentPreviewShow(appId, entry, {
        ...slot,
        cssWidth: css.width,
        cssHeight: css.height,
        bezel: chromeHost && !fillHost,
        trialHint: trialHintRef.current ?? '',
        trialHintDismiss: trialHintDismissRef.current ?? '',
        surfaceMark: createPreview ? t('studio.surface.test') : '',
      })
    }
    sendNativeSlotRef.current = send
    const unsubMoving = subscribeCreatePagerMoving(send)
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(send) : null
    slotObserverRef.current = ro
    if (nativeSlotRef.current) ro?.observe(nativeSlotRef.current)
    let imeRaf = 0
    const root = document.documentElement
    const imeObs = new MutationObserver(() => {
      if (imeRaf) cancelAnimationFrame(imeRaf)
      imeRaf = requestAnimationFrame(() => {
        imeRaf = 0
        send()
      })
    })
    imeObs.observe(root, { attributes: true, attributeFilter: ['class', 'style'] })
    send()
    window.addEventListener('resize', send)
    return () => {
      sendNativeSlotRef.current = () => {}
      slotObserverRef.current = null
      unsubMoving()
      ro?.disconnect()
      imeObs.disconnect()
      if (imeRaf) cancelAnimationFrame(imeRaf)
      window.removeEventListener('resize', send)
      studioAgentPreviewHide()
    }
  }, [
    nativeIsolatePreview,
    hideNativePreview,
    appId,
    entry,
    reloadToken,
    landscape,
    chromeHost,
    createPreview,
    inlineScene,
  ])

  const rainVariant = nativeRain?.variant
  const rainSource = nativeRain?.source
  const rainActive = nativeRain?.active
  const rainPersist = nativeRain?.persist
  useEffect(() => {
    if (!nativeIsolatePreview) return
    if (hideNativePreview || !rainVariant || rainSource == null) {
      studioAgentPreviewRain(null)
      return
    }
    studioAgentPreviewRain({
      variant: rainVariant,
      source: rainSource,
      persist: rainPersist,
      active: rainActive,
    })
    return () => {
      studioAgentPreviewRain(null)
    }
  }, [nativeIsolatePreview, hideNativePreview, rainVariant, rainSource, rainActive, rainPersist])

  useEffect(() => {
    if (!nativeIsolatePreview || !onNativeRainExhausted) return
    const onRain = (event: Event) => {
      const detail = (event as CustomEvent<{ type?: string }>).detail
      if (detail?.type === 'exhausted') onNativeRainExhausted()
    }
    window.addEventListener(STUDIO_PREVIEW_RAIN_EVENT, onRain)
    return () => window.removeEventListener(STUDIO_PREVIEW_RAIN_EVENT, onRain)
  }, [nativeIsolatePreview, onNativeRainExhausted])

  const runner = nativeIsolatePreview ? (
    <div ref={onNativeSlot} className="preview-native-slot" />
  ) : stage ? (
    stage
  ) : runnerSuppressed ? null : (
    <RunnerFrame
      studioPreview
      files={files}
      entry={entry}
      reloadToken={reloadToken}
      appId={appId}
      storageAppId={trialPreview ? previewStorageAppId(appId) : undefined}
      hostBridge={hostBridge}
      hostHandlers={hostHandlers}
      capabilityBridge={capabilityBridge}
      shareBridge={shareBridge}
      portsBridge={portsBridge}
      lanBridge={lanBridge}
      lightAppBridgeSource={lightAppBridgeSource}
      onPortPicker={onPortPicker}
      onAppPatched={onAppPatched}
      onErrors={onErrors}
      visible={visible}
      bridgeActive={runnerBridgeActive}
      title={
        title ||
        (hostBridge
          ? t('studio.preview.title.home')
          : t('studio.preview.title.app'))
      }
      className={className}
      probeScripts={probeScripts}
      hostWritesFrozen={hostWritesFrozen}
    />
  )
  return (
    <div className="studio-preview-frame">
      <PreviewFloatWindow
        appId={appId}
        chromeHost={chromeHost}
        landscape={landscape}
        createPreview={createPreview}
        createSheet={createSheet}
        inlineScene={inlineScene}
        railActions={railActions}
        empty={emptyStarter}
        showTrialHint={trialPreview}
        overlayPreview={overlayPreview}
        nativeIsolatePreview={nativeIsolatePreview}
        createPreviewVisible={createPreviewVisible}
        onTrialHintChange={(text, dismissLabel) => {
          trialHintRef.current = text
          trialHintDismissRef.current = dismissLabel ?? null
          sendNativeSlotRef.current()
        }}
        onOriginMotionTick={(phase) => {
          if (phase === 'hide') {
            originMotionFrozenRef.current = true
            studioAgentPreviewHide()
            return
          }
          originMotionFrozenRef.current = false
          sendNativeSlotRef.current()
        }}
        onAttentionChange={onAttentionChange}
        onLayoutShift={() => {
          if (nativeIsolatePreview) {
            requestAnimationFrame(() => sendNativeSlotRef.current())
          }
        }}
        overlays={overlays}
      >
        {runner}
      </PreviewFloatWindow>
    </div>
  )
}

/** Deterministic stubs for Studio skin preview (no navigation side effects). */
export function createStudioHostBridgeStubs(): HostBridgeHandlers {
  return {
    listApps: async () => [],
    openApp: async () => ({ ok: true, stub: true }),
    installPreset: async (presetId: string) => ({
      id: `stub-${presetId}`,
      name: presetId,
      description: '',
      updatedAt: Date.now(),
      presetId,
    }),
    openSettings: async () => ({ ok: true, stub: true }),
    openStudio: async () => ({ ok: true, stub: true }),
    openLibrary: async () => ({ ok: true, stub: true }),
    requestAddToHomeScreen: async () => ({ ok: true, stub: true }),
    requestPinShortcut: async () => ({ ok: true, stub: true }),
    getLastAppId: async () => null,
  }
}
