import { PERSONAL_WEB, PERSONAL_SANDBOX, PERSONAL_PERMISSIONS } from '../lib/personalWeb.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  markHostPagePerf,
  measureHostPagePerf,
} from '../lib/diagnostics/hostPagePerf'
import type { AppFileMap, PocketApp, RuntimeErrorPayload } from '../types'
import { getAppStorageSnapshot } from '../lib/db'
import { isAppInMineSpace, subscribeOpenMinePackage } from '../lib/mineBridge.ts'
import {
  buildHostLayoutImeMessage,
  readHostKeyboardOpen,
  readPreviewSafeInsets,
  residualKeyboardInsetForFrame,
  residualSafeInsetsForFrame,
} from '../lib/hostIme'
import { buildRuntimeDocument } from '../lib/runtime'
import { setPairActor } from '../lib/pairBridge.ts'
import { subscribeHostPlugins } from '../lib/capability/context.ts'
import { resolveRunnerBridgeIntent } from './runnerFrameBridgeIntent.ts'
import { buildRunnerFrameRuntimeTierOptions } from './buildRunnerFrameRuntimeDoc.ts'
import { createRunnerFrameOnMessage } from './runnerFrameOnMessage.ts'
import type { HostBridgeHandlers } from './runnerFrameTypes.ts'
export type { HostBridgeHandlers } from './runnerFrameTypes.ts'
import {
  subscribeCloudSession,
} from '../lib/cloud/index.ts'
import { subscribeServiceProfile } from '../lib/cloud/serviceProfile.ts'
import { subscribeAlertActions } from '../lib/alerts'
import { releaseLightAppKeepAlive } from '../lib/keepAlive/lightAppKeepAlive.ts'
import { releaseAllDeviceWake } from '../lib/deviceHost'
import { cancelAllSpeechRecordSessions } from '../lib/speech/speechBridge.generated.ts'
import {
  beginAutoSpeechScene,
  endAutoSpeechScene,
} from '../lib/speech/micOpenSfx.ts'
import { SPEECH_ONDEVICE_CHANGE_EVENT } from '../lib/speech/speechBridge.generated.ts'
import { ONDEVICE_LLM_CHANGE_EVENT } from '../lib/llm/ondevice/prefs.ts'
import { disposeVoxelBridgeApp } from '../lib/voxel/bridgeHost'
import { currentLanBridge } from '../lib/lanBridge'
import { currentGamepadBridge } from '../lib/gamepadBridge'
import {
  registerLiveFrame,
  unregisterLiveFrame,
} from '../lib/scene/liveFrames'
import { rejectPendingLiveRequests } from '../lib/scene/portRequest'
import {
  addCameraFrameListener,
  ackCameraFrame,
  stopHostCameraPreview,
} from '../lib/runtime/cameraBridgeHost.ts'
import {
  addDetectBoxesListener,
  stopDetectWatch,
} from '../lib/runtime/detectHost.ts'
import {
  addMotionSampleListener,
  releaseAllMotion,
} from '../lib/motionHost.ts'
import {
  addShakeListener,
  releaseAllShake,
} from '../lib/shakeHost.ts'
import { t } from '../lib/i18n/runtime.ts'
import { attachIframePreviewProbe } from '../lib/studio/previewProbe.ts'
import { Notice } from './Notice'
import { reportProcessError } from '../lib/diagnostics/reportProcessError'
import type { IssueKind } from '../lib/diagnostics/issueJournal'

interface Props {
  files: AppFileMap
  entry: string
  reloadToken: number
  appId?: string
  /** Sandbox localStorage namespace. Defaults to appId. Preview uses a sibling id. */
  storageAppId?: string
  hostBridge?: boolean
  hostHandlers?: HostBridgeHandlers
  /** Enable external capability bridge (RunView only). */
  capabilityBridge?: boolean
  /** Enable sepzok.share bridge (RunView only). */
  shareBridge?: boolean
  /** Enable sepzok.ports bridge (RunView only). */
  portsBridge?: boolean
  /** Enable sepzok.lan bridge (RunView only). */
  lanBridge?: boolean
  /** When set, derive minimal bridge flags from app metadata (F2). */
  lightAppBridgeSource?: Pick<
    PocketApp,
    | 'origin'
    | 'presetId'
    | 'files'
    | 'requestedCapabilities'
    | 'ports'
    | 'acceptShare'
    | 'acceptKeyboard'
    | 'pairRole'
    | 'packageKey'
  >
  onErrors?: (errors: RuntimeErrorPayload[]) => void
  /** When emit needs a picker, host may show UI. */
  onPortPicker?: (info: {
    deliveryId: string
    candidates: {
      appId: string
      name: string
      packageKey: string
      portId: string
      label: string
    }[]
  }) => void
  title?: string
  className?: string
  /** After listPreview set/clear so the home list can refresh. */
  onAppPatched?: (appId: string) => void
  /** Off-screen / parked preview — skip srcdoc build and IME polling. */
  visible?: boolean
  /**
   * Desktop warm phone: keep painting (visible=true) but do not own host IME /
   * fullscreen live-frame / foreground surface signals. Default true.
   */
  bridgeActive?: boolean
  studioPreview?: boolean
  /** Home dashboard cell: no keep-alive, height clamped by host. */
  surface?: 'run' | 'widget'
  /**
   * Studio preview only: scripts installed by preview probes. They run inside this
   * sandboxed document and talk to the host through `previewProbe`. The run view
   * and exports never pass them.
   */
  probeScripts?: readonly string[]
  /** Peek underlay: block host-side app storage / list-preview writes. */
  hostWritesFrozen?: boolean
}

export function RunnerFrame({
  files,
  entry,
  reloadToken,
  appId,
  storageAppId,
  hostBridge = false,
  hostHandlers,
  capabilityBridge = false,
  shareBridge = false,
  portsBridge = false,
  lanBridge = false,
  lightAppBridgeSource,
  onErrors,
  onPortPicker,
  onAppPatched,
  title = t('studio.runner.title.default'),
  className = 'preview-frame',
  visible = true,
  bridgeActive = true,
  studioPreview = false,
  surface = 'run',
  probeScripts,
  hostWritesFrozen = false,
}: Props) {
  const hostWritesFrozenRef = useRef(hostWritesFrozen)
  hostWritesFrozenRef.current = hostWritesFrozen
  const bridgeIntent = useMemo(
    () =>
      resolveRunnerBridgeIntent({
        lightAppBridgeSource,
        files,
        capabilityBridge,
        shareBridge,
        portsBridge,
        lanBridge,
      }),
    [
      lightAppBridgeSource,
      files,
      capabilityBridge,
      shareBridge,
      portsBridge,
      lanBridge,
    ],
  )
  const [srcdoc, setSrcdoc] = useState('')
  const [bootError, setBootError] = useState('')
  /**
   * Remount the iframe after a new document is ready. Do not tear down a live
   * srcdoc frame with `src = 'about:blank'` — once `src` is set, Chromium
   * ignores later `srcDoc` updates (same-string reload at Studio "做好了"
   * stays white).
   */
  const [frameGen, setFrameGen] = useState(0)
  /** Bumps when gateway pairs or host plugin spaces change so bridges rebuild. */
  const [gatewayEpoch, setGatewayEpoch] = useState(0)
  /** Latest files for srcdoc build — identity changes alone must not remount. */
  const filesRef = useRef(files)
  filesRef.current = files
  /** Last committed srcdoc string — skip frameGen when the document is unchanged. */
  const srcdocRef = useRef('')
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const handlersRef = useRef(hostHandlers)
  handlersRef.current = hostHandlers
  const onErrorsRef = useRef(onErrors)
  onErrorsRef.current = onErrors
  const onPortPickerRef = useRef(onPortPicker)
  onPortPickerRef.current = onPortPicker
  const onAppPatchedRef = useRef(onAppPatched)
  onAppPatchedRef.current = onAppPatched
  const persistAppId = storageAppId || appId
  const usageActiveRef = useRef(bridgeActive && visible)
  usageActiveRef.current = bridgeActive && visible
  const appIdRef = useRef(appId)
  appIdRef.current = appId
  const persistAppIdRef = useRef(persistAppId)
  persistAppIdRef.current = persistAppId
  const packageKeyRef = useRef(
    String(lightAppBridgeSource?.packageKey || '').trim(),
  )
  packageKeyRef.current = String(lightAppBridgeSource?.packageKey || '').trim()
  const suppressMineApplyRef = useRef(false)
  const titleRef = useRef(title)
  titleRef.current = title

  useEffect(() => {
    if (PERSONAL_WEB) return
    if (!appId) {
      setPairActor(null)
      return
    }
    const role = lightAppBridgeSource?.pairRole
    setPairActor({
      appId,
      ...(role === 'service' || role === 'client' ? { pairRole: role } : {}),
    })
    return () => setPairActor(null)
  }, [appId, lightAppBridgeSource?.pairRole])

  useEffect(() => {
    if (PERSONAL_WEB) return
    if (!appId) return
    const key = `app:${appId}`
    beginAutoSpeechScene(key)
    return () => endAutoSpeechScene(key)
  }, [appId, reloadToken])

  useEffect(() => {
    if (PERSONAL_WEB) return
    if (!visible || !appId || !bridgeIntent.portsBridge) return
    registerLiveFrame({
      appId,
      packageKey: lightAppBridgeSource?.packageKey,
      // Only the focused (bridgeActive) run claims fullscreen live ownership.
      fullscreen: surface !== 'widget' && bridgeActive,
      postEvent: (payload) => {
        iframeRef.current?.contentWindow?.postMessage(
          {
            source: 'sepzap-ports',
            type: 'event',
            ...payload,
          },
          '*',
        )
      },
    })
    return () => {
      unregisterLiveFrame(appId)
      rejectPendingLiveRequests(appId, '未处理的请求')
    }
  }, [
    appId,
    visible,
    bridgeActive,
    surface,
    bridgeIntent.portsBridge,
    lightAppBridgeSource?.packageKey,
  ])

  /** Tell light apps they are background-visible (warm desktop phone). */
  useEffect(() => {
    if (!visible || !srcdoc) return
    const post = () => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      const state = bridgeActive ? 'foreground' : 'background'
      win.postMessage(
        { source: 'sepzok-host', type: 'surface', state },
        '*',
      )
    }
    post()
    const frame = iframeRef.current
    frame?.addEventListener('load', post)
    return () => frame?.removeEventListener('load', post)
  }, [visible, bridgeActive, srcdoc, reloadToken, frameGen])

  useEffect(() => {
    const id = persistAppId
    return () => {
      if (id) releaseLightAppKeepAlive(id)
    }
  }, [persistAppId])

  /** E10: open mine-space record — refresh iframe when a newer rev arrives. */
  useEffect(() => {
    if (PERSONAL_WEB) return
    const pk = packageKeyRef.current
    if (!pk || !isAppInMineSpace(pk)) return
    return subscribeOpenMinePackage(pk, (rev) => {
      if (suppressMineApplyRef.current) return
      const win = iframeRef.current?.contentWindow
      if (!win) return
      if (rev.deletedAt) {
        win.postMessage(
          {
            source: 'sepzap-storage',
            type: 'apply',
            method: 'removeItem',
            key: rev.key,
          },
          '*',
        )
        return
      }
      win.postMessage(
        {
          source: 'sepzap-storage',
          type: 'apply',
          method: 'setItem',
          key: rev.key,
          value: rev.value,
        },
        '*',
      )
    })
  }, [
    lightAppBridgeSource?.packageKey,
    persistAppId,
    appId,
    reloadToken,
    frameGen,
  ])

  useEffect(() => {
    const bump = () => setGatewayEpoch((n) => n + 1)
    window.addEventListener('sepzok-gateway-changed', bump)
    const unsubPlugins = subscribeHostPlugins(bump)
    const unsubCloud = subscribeCloudSession(bump)
    const unsubProfile = subscribeServiceProfile(bump)
    return () => {
      window.removeEventListener('sepzok-gateway-changed', bump)
      unsubPlugins()
      unsubCloud()
      unsubProfile()
    }
  }, [])

  useEffect(() => {
    if (!visible) {
      markHostPagePerf('srcdoc_skip', { appId, title, reason: 'hidden' })
      return
    }
    markHostPagePerf('srcdoc_start', { appId, title })
    let cancelled = false
    const collected: RuntimeErrorPayload[] = []
    const runtimeErrorTimer = { current: undefined as number | undefined }
    /** iframe request id → active capability stream handle */
    const activeCapabilityStreams = new Map<
      number,
      { cancel: () => void; done: Promise<string> }
    >()

    const flush = () => {
      onErrorsRef.current?.([...collected])
    }

    const bridgeFail = (
      kind: IssueKind,
      err: unknown,
      tags: string[],
    ): string => {
      const message = err instanceof Error ? err.message : String(err)
      reportProcessError(err, {
        kind,
        appId: appIdRef.current,
        tags,
      })
      return message
    }

    void (async () => {
      try {
        const storageStarted =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now()
        const storageSnapshot = persistAppId
          ? await getAppStorageSnapshot(persistAppId)
          : undefined
        let injectedStorage = storageSnapshot
        if (persistAppId && injectedStorage) {
          const { migrateLiveAppStorage } = await import(
            '../lib/appVersionHost.ts'
          )
          const migrated = await migrateLiveAppStorage(
            persistAppId,
            filesRef.current,
            injectedStorage,
          )
          if (migrated.error) {
            bridgeFail('app_runtime', new Error(migrated.error), [
              'data-migrate',
            ])
          } else {
            injectedStorage = migrated.storage
          }
        }
        if (persistAppId && filesRef.current['db-schema.json'] &&
          lightAppBridgeSource?.requestedCapabilities?.some(r=>r.connectionId==='sepzok-store')) {
          const { migrateLiveAppDb } = await import('../lib/appDbHost.ts')
          if (cancelled) return
          const dbMigrated = await migrateLiveAppDb(
            persistAppId,
            filesRef.current,
            () => cancelled,
          )
          if (cancelled) return
          if (dbMigrated.error) {
            bridgeFail('app_runtime', new Error(dbMigrated.error), [
              'db-migrate',
            ])
          }
        }
        if (cancelled) return
        markHostPagePerf('srcdoc_storage', {
          appId,
          dur:
            (typeof performance !== 'undefined' &&
            typeof performance.now === 'function'
              ? performance.now()
              : Date.now()) - storageStarted,
          hasSnapshot: Boolean(storageSnapshot),
        })
        const doc = measureHostPagePerf(
          'srcdoc_build',
          () =>
            buildRuntimeDocument(
              filesRef.current,
              entry,
              {
                ...buildRunnerFrameRuntimeTierOptions({
                  hostBridge,
                  appId,
                  title,
                  files: filesRef.current,
                  injectedStorage,
                  surface,
                  capabilityBridge,
                  shareBridge,
                  portsBridge,
                  lanBridge,
                  lightAppBridgeSource,
                }),
                ...(probeScripts?.length
                  ? { appendScripts: [...probeScripts] }
                  : {}),
              },
            ),
          { appId, title },
        )
        if (cancelled) return
        const nextDoc = doc.srcdoc
        if (nextDoc === srcdocRef.current) {
          markHostPagePerf('srcdoc_ready', {
            appId,
            title,
            bytes: nextDoc.length,
            unchanged: true,
          })
          setBootError('')
          onErrorsRef.current?.([])
          return
        }
        srcdocRef.current = nextDoc
        setSrcdoc(nextDoc)
        setFrameGen((n) => n + 1)
        markHostPagePerf('srcdoc_ready', {
          appId,
          title,
          bytes: nextDoc.length,
        })
        setBootError('')
        onErrorsRef.current?.([])
      } catch (err) {
        if (cancelled) return
        srcdocRef.current = ''
        setSrcdoc('')
        const message = err instanceof Error ? err.message : String(err)
        setBootError(message)
        // Parent onErrors journals (preview_runtime / app_runtime); avoid double write.
        onErrorsRef.current?.([{ type: 'error', message }])
      }
    })()

    const onMessage = createRunnerFrameOnMessage({
      iframeRef,
      files: filesRef.current,
      entry,
      bridgeIntent,
      usageActiveRef,
      studioPreview,
      hostBridge,
      appId,
      title,
      lightAppBridgeSource,
      appIdRef,
      persistAppIdRef,
      packageKeyRef,
      handlersRef,
      onAppPatchedRef,
      onPortPickerRef,
      titleRef,
      suppressMineApplyRef,
      collected,
      flush,
      runtimeErrorTimer,
      activeCapabilityStreams,
      bridgeFail,
      hostWritesFrozenRef,
    })


    window.addEventListener('message', onMessage)
    const stopMotionSamples = PERSONAL_WEB ? undefined : addMotionSampleListener((sample) => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage({ source: 'sepzok-motion', type: 'sample', sample }, '*')
    })
    const stopShakeEvents = PERSONAL_WEB ? undefined : addShakeListener((event) => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage({ source: 'sepzok-shake', type: 'shake', event }, '*')
    })
    const stopCameraFrames = PERSONAL_WEB ? undefined : addCameraFrameListener((frame) => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      try {
        win.postMessage(
          { source: 'sepzok-camera', type: 'frame', frame },
          '*',
          [frame.bitmap],
        )
      } catch {
        try {
          frame.bitmap.close()
        } catch {
          /* already closed */
        }
        ackCameraFrame()
      }
    })
    const stopDetectBoxes = PERSONAL_WEB ? undefined : addDetectBoxesListener((frame) => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage({ source: 'sepzok-detect', type: 'boxes', frame }, '*')
    })
    return () => {
      cancelled = true
      window.removeEventListener('message', onMessage)
      window.clearTimeout(runtimeErrorTimer.current)
      stopMotionSamples?.()
      stopShakeEvents?.()
      stopCameraFrames?.()
      stopDetectBoxes?.()
      stopHostCameraPreview()
      stopDetectWatch()
      releaseAllShake()
      releaseAllMotion()
      for (const handle of activeCapabilityStreams.values()) {
        try {
          handle.cancel()
        } catch {
          /* ignore */
        }
      }
      activeCapabilityStreams.clear()
      cancelAllSpeechRecordSessions()
      releaseAllDeviceWake()
      if (persistAppIdRef.current) disposeVoxelBridgeApp(persistAppIdRef.current)
    }
  }, [
    entry,
    reloadToken,
    hostBridge,
    capabilityBridge,
    shareBridge,
    portsBridge,
    lanBridge,
    appId,
    persistAppId,
    gatewayEpoch,
    studioPreview,
    lightAppBridgeSource,
    visible,
    surface,
    probeScripts,
  ])

  /** Probe messages count only from this frame's own window. */
  useEffect(() => {
    if (!probeScripts?.length) return
    return attachIframePreviewProbe(() => iframeRef.current?.contentWindow)
  }, [probeScripts])

  /** Notify light apps when host speech prefs change (settings or in-app switch). */
  useEffect(() => {
    if (PERSONAL_WEB) return
    const notify = () => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage(
        { source: 'sepzok-speech-record', type: 'prefs-changed' },
        '*',
      )
    }
    window.addEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, notify)
    return () => window.removeEventListener(SPEECH_ONDEVICE_CHANGE_EVENT, notify)
  }, [reloadToken, appId])

  /** Notify light apps when host LLM prefs change (settings or in-app switch). */
  useEffect(() => {
    if (PERSONAL_WEB) return
    const notify = () => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage({ source: 'sepzap-ai-prefs', type: 'prefs-changed' }, '*')
      win.postMessage({ source: 'sepzok-reply-prefs', type: 'prefs-changed' }, '*')
    }
    const onGateway = () => notify()
    window.addEventListener(ONDEVICE_LLM_CHANGE_EVENT, notify)
    window.addEventListener('sepzok-gateway-changed', onGateway)
    return () => {
      window.removeEventListener(ONDEVICE_LLM_CHANGE_EVENT, notify)
      window.removeEventListener('sepzok-gateway-changed', onGateway)
    }
  }, [reloadToken, appId])

  /** Forward LAN native/host events into the light-app iframe. */
  useEffect(() => {
    if (PERSONAL_WEB) return
    if (!bridgeIntent.lanBridge || !appId) return
    const lanBridge = currentLanBridge()
    if (!lanBridge) return
    const unsub = lanBridge.subscribeLanHostEvents(appId, (event, payload) => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage(
        { source: 'sepzap-lan', type: 'event', event, payload },
        '*',
      )
    })
    return () => {
      unsub()
      void lanBridge.handleLanBridgeRequest(appId, {
        source: 'sepzap-lan',
        type: 'request',
        id: 0,
        method: 'leave',
      }).catch(() => {
        /* leave best-effort on unmount */
      })
    }
  }, [bridgeIntent.lanBridge, appId, reloadToken])

  /** Forward gamepad host events into the light-app iframe while the app session is active. */
  useEffect(() => {
    if (PERSONAL_WEB) return
    if (!bridgeIntent.gamepadBridge || !appId) return
    const bridge = currentGamepadBridge()
    if (!bridge) return
    const unsub = bridge.subscribeGamepadHostEvents(appId, (event) => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage({ source: 'sepzok-gamepad', type: 'event', event }, '*')
    })
    return () => {
      unsub()
      void bridge
        .handleGamepadBridgeRequest(appId, {
          source: 'sepzok-gamepad',
          type: 'request',
          id: 0,
          method: 'stop',
        })
        .catch(() => {
          /* stop best-effort on unmount */
        })
    }
  }, [bridgeIntent.gamepadBridge, appId, reloadToken])

  /** Forward fullscreen alert accept/dismiss/superseded to the owning iframe. */
  useEffect(() => {
    if (PERSONAL_WEB) return
    if (!persistAppId) return
    return subscribeAlertActions((detail) => {
      if (detail.appId !== persistAppId) return
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage(
        {
          source: 'sepzap-alert',
          type: 'event',
          event: 'action',
          payload: detail,
        },
        '*',
      )
    })
  }, [persistAppId, reloadToken])

  /** Notify home iframe that business apps changed. */
  useEffect(() => {
    if (PERSONAL_WEB) return
    if (!hostBridge) return
    const notify = () => {
      const win = iframeRef.current?.contentWindow
      if (!win) return
      win.postMessage(
        { source: 'sepzok-host', type: 'event', event: 'appsChanged' },
        '*',
      )
    }
    window.addEventListener('sepzok-apps-mutated', notify)
    return () => window.removeEventListener('sepzok-apps-mutated', notify)
  }, [hostBridge, reloadToken])

  /** Forward residual host IME into srcdoc (skip amount already consumed by .app-shell pad). */
  useEffect(() => {
    if (!visible || !bridgeActive) return
    let lastKey = ''
    const post = () => {
      const frame = iframeRef.current
      const win = frame?.contentWindow
      if (!frame || !win) return
      const preview = readPreviewSafeInsets(frame)
      const hostSafe = preview ? null : residualSafeInsetsForFrame(frame)
      const safeTop = preview ? preview.safeTop : hostSafe?.safeTop
      const safeBottom = preview ? preview.safeBottom : hostSafe?.safeBottom
      const hostImeOpen = readHostKeyboardOpen()
      const inset = Math.max(
        residualKeyboardInsetForFrame(frame),
        preview?.keyboardInset ?? 0,
      )
      const key = `${inset}:${hostImeOpen ? 1 : 0}:${safeTop ?? ''}:${safeBottom ?? ''}`
      if (key === lastKey) return
      lastKey = key
      win.postMessage(
        buildHostLayoutImeMessage(inset, {
          ...(safeTop != null ? { safeTop } : {}),
          ...(safeBottom != null ? { safeBottom } : {}),
          hostImeOpen,
        }),
        '*',
      )
    }
    const onFrameLoad = () => {
      lastKey = ''
      post()
    }
    const frameEl = iframeRef.current
    post()
    frameEl?.addEventListener('load', onFrameLoad)
    window.visualViewport?.addEventListener('resize', post)
    window.visualViewport?.addEventListener('scroll', post)
    window.addEventListener('resize', post)
    const root = document.documentElement
    const obs = new MutationObserver(post)
    obs.observe(root, { attributes: true, attributeFilter: ['class', 'style'] })
    const previewHost = frameEl?.closest('[data-preview-device]')
    if (previewHost) {
      obs.observe(previewHost, {
        attributes: true,
        attributeFilter: ['style'],
      })
    }
    const resizeObs =
      typeof ResizeObserver === 'function' && frameEl
        ? new ResizeObserver(post)
        : null
    if (frameEl && resizeObs) resizeObs.observe(frameEl)
    return () => {
      frameEl?.removeEventListener('load', onFrameLoad)
      window.visualViewport?.removeEventListener('resize', post)
      window.visualViewport?.removeEventListener('scroll', post)
      window.removeEventListener('resize', post)
      obs.disconnect()
      resizeObs?.disconnect()
    }
  }, [reloadToken, srcdoc, visible, bridgeActive])

  if (bootError) {
    return (
      <Notice tone="error" flush>
        {t('studio.runner.bootFailed', { message: bootError })}
      </Notice>
    )
  }

  if (!srcdoc) {
    return (
      <Notice flush>{t('studio.runner.preparing')}</Notice>
    )
  }

  return (
    <iframe
      key={frameGen}
      ref={iframeRef}
      className={className}
      title={title}
      srcDoc={srcdoc}
      sandbox={PERSONAL_WEB ? PERSONAL_SANDBOX : 'allow-scripts allow-forms allow-modals allow-popups'}
      allow={PERSONAL_WEB ? PERSONAL_PERMISSIONS : 'geolocation; autoplay; clipboard-write'}
      referrerPolicy="no-referrer"
      onLoad={(event) => {
        if (!event.currentTarget.srcdoc) return
        markHostPagePerf('iframe_load', { appId, title })
      }}
    />
  )
}

export function emitAppsMutated(): void {
  window.dispatchEvent(new Event('sepzok-apps-mutated'))
}
