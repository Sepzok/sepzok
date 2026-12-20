import { runtimeSource } from '../lib/llm/usageSource.ts'
import { PERSONAL_WEB } from '../lib/personalWeb.ts'
import type { MutableRefObject, RefObject } from 'react'
import type { AppFileMap, PocketApp, RuntimeErrorPayload } from '../types'
import { applyAppStorageMutation } from '../lib/db'
import { isAppInMineSpace, noteMineLocalStorageWrite } from '../lib/mineBridge.ts'
import {
  isRuntimeMessage,
  isStorageMutation,
  isHostBridgeRequest,
  isCapabilityBridgeRequest,
  type HostBridgeMethod,
} from '../lib/runtime'
import {
  runtimeInvokeCapability,
  runtimeInvokeCapabilityStream,
  runtimeListCapabilities,
} from '../lib/gateway/agent'
import {
  invokeLightAppCapabilityStreamWithEnsure,
  invokeLightAppCapabilityWithEnsure,
} from '../lib/capability/ensureReady.ts'
import { isGatewayPaired } from '../lib/gateway/client'
import { capabilityInvokeAllowedUnpaired } from '../lib/gateway/grantsCovered.ts'
import { loadSettings } from '../lib/settings.ts'
import { resolveWebSearchEngine } from '../lib/webSearch/resolve.ts'
import { isHostSpaceActive } from '../lib/capability/context.ts'
import { HOST_SPACES } from '../lib/capability/hostPlugins.ts'
import { pluginRouteEnabled } from '../lib/capability/pluginRoutes.assembled.ts'
import { isLightAppConnectionId } from '../lib/capability/lightAppInvoke.ts'
import {
  handleAlertBridgeRequest,
  isAlertBridgeRequest,
} from '../lib/alerts'
import {
  handleRemindBridgeRequest,
  isRemindBridgeRequest,
} from '../lib/reminders'
import {
  handleKeepAliveBridgeRequest,
  isKeepAliveBridgeRequest,
} from '../lib/keepAlive/lightAppKeepAlive.ts'
import {
  handleDeviceBridgeRequest,
  isDeviceBridgeRequest,
} from '../lib/deviceHost'
import {
  handleClipboardBridgeRequest,
  isClipboardBridgeRequest,
} from '../lib/clipboardHost'
import {
  handleImeBridgeRequest,
  isImeBridgeRequest,
} from '../lib/speech/speechBridge.generated.ts'
import {
  handleConnectionsBridgeRequest,
  isConnectionsBridgeRequest,
} from '../lib/connectionsHost'
import {
  handleCloudFnBridgeRequest,
  isCloudFnBridgeRequest,
} from '../lib/runtime/cloudFnBridge.ts'
import {
  handleCloudCapBridgeRequest,
  isCloudCapBridgeRequest,
} from '../lib/runtime/cloudCapBridge.ts'
import {
  handleSpeechRecordRequest,
  isSpeechRecordRequest,
} from '../lib/speech/speechBridge.generated.ts'
import {
  handleLlmPrefsRequest,
  isLlmPrefsRequest,
} from '../lib/llm/hostLlmBridge.ts'
import {
  handleSlmPrefsRequest,
  isSlmPrefsRequest,
} from '../lib/llm/hostSlmBridge.ts'
import {
  handleModelSlotBridgeRequest,
  isModelSlotBridgeRequest,
} from '../lib/modelSlots/hostBridge.ts'
import {
  handleListPreviewBridgeRequest,
  handlePreviewListPreviewBridgeRequest,
  isListPreviewBridgeRequest,
} from '../lib/listPreview'
import {
  handleQuickActionBridgeRequest,
  isQuickActionBridgeRequest,
} from '../lib/quickActions.ts'
import {
  handleScanBridgeRequest,
  isScanBridgeRequest,
} from '../lib/hostScan.ts'
import {
  handleHomeInfoBridgeRequest,
  isHomeInfoBridgeRequest,
} from '../lib/home/homeInfoBridgeHost.ts'
import {
  handleShareBridgeRequest,
  isShareBridgeRequest,
} from '../lib/shareTarget'
import {
  canHostMediaPick,
  handleMediaBridgeRequest,
  isMediaBridgeRequest,
} from '../lib/runtime/mediaBridgeHost.ts'
import { PrivateAccessDeclined } from '../lib/runtime/privateAccess.ts'
import {
  handleFilesBridgeRequest,
  isFilesBridgeRequest,
} from '../lib/runtime/filesBridgeHost.ts'
import { isStoreBridgeRequest } from '../lib/runtime/storeBridgeHost.ts'
import { respondToStore } from './runnerFrameStore.ts'
import {
  ackCameraFrame,
  handleCameraBridgeRequest,
  isCameraBridgeRequest,
  isCameraFrameAck,
} from '../lib/runtime/cameraBridgeHost.ts'
import {
  handleSessionBridgeRequest,
  isSessionBridgeRequest,
} from '../lib/runtime/sessionBridgeHost.ts'
import { rewriteOfficialConnectionId } from '../lib/capability/officialConnectionIds.ts'
import { declaredRequestedCapabilities } from '../lib/hostCapabilityDeclaration.ts'
import {
  handleDetectBridgeRequest,
  isDetectBridgeRequest,
} from '../lib/runtime/detectHost.ts'
import {
  handleActivityBridgeRequest,
  isActivityBridgeRequest,
} from '../lib/activityHost.ts'
import {
  handleMotionBridgeRequest,
  isMotionBridgeRequest,
} from '../lib/motionHost.ts'
import {
  handleShakeBridgeRequest,
  isShakeBridgeRequest,
} from '../lib/shakeHost.ts'
import {
  handleTranslateBridgeRequest,
  isTranslateBridgeRequest,
} from '../lib/translateHost.ts'
import {
  handleHostPermRequest,
  isHostPermRequest,
} from '../lib/hostPermissionIframe.ts'
import { isDrawBridgeRequest } from '../lib/runtime/drawBridge'
import { runSpriteBuild, runSpriteEdit } from '../lib/draw/hostService'
import {
  isVoxelBridgeEnvelope,
  isVoxelBridgeRequest,
} from '../lib/runtime/voxelBridge'
import { handleVoxelBridgeRequest } from '../lib/voxel/bridgeHost'
import { currentLanBridge } from '../lib/lanBridge'
import { currentGamepadBridge } from '../lib/gamepadBridge'
import {
  handlePortBridgeRequest,
  isPortBridgeRequest,
} from '../lib/scene/portBridge'
import {
  handleHarnessBridgeRequest,
  isHarnessBridgeRequest,
} from '../lib/harness/bridge'
import { t } from '../lib/i18n/runtime.ts'
import { reportCapabilityInvokeFailure } from '../lib/diagnostics/capabilityTestReport'
import type { IssueKind } from '../lib/diagnostics/issueJournal'
import { surfaceLightAppInvokeFailure } from '../lib/capability/lightAppInvokeReport'
import { isLightAppInvokeError } from '../lib/capability/lightAppInvokeError.ts'
import {
  admitLightAppBridgeMessage,
  lightAppBridgeMessageFromCurrentFrame,
} from './runnerFrameBridgeGate.ts'
import type { RunnerBridgeIntent } from './runnerFrameBridgeIntent.ts'
import type { HostBridgeHandlers } from './runnerFrameTypes.ts'
import {
  CREATE_UNDERLAY_PEEK_WRITE_DENIED,
  hostPersistBridgeHit,
} from '../lib/studio/createUnderlayHostWriteGuard.ts'

export type RunnerFrameOnMessageCtx = {
  iframeRef: RefObject<HTMLIFrameElement | null>
  files: AppFileMap
  entry: string
  studioPreview?: boolean
  usageActiveRef?: MutableRefObject<boolean>
  bridgeIntent: RunnerBridgeIntent
  hostBridge: boolean
  appId: string | undefined
  title: string
  lightAppBridgeSource?: Pick<
    PocketApp,
    | 'origin'
    | 'presetId'
    | 'files'
    | 'requestedCapabilities'
    | 'recordContractVersion'
    | 'ports'
    | 'acceptShare'
    | 'acceptKeyboard'
    | 'pairRole'
    | 'packageKey'
  >
  appIdRef: MutableRefObject<string | undefined>
  persistAppIdRef: MutableRefObject<string | undefined>
  packageKeyRef: MutableRefObject<string>
  handlersRef: MutableRefObject<HostBridgeHandlers | undefined>
  onAppPatchedRef: MutableRefObject<((appId: string) => void) | undefined>
  onPortPickerRef: MutableRefObject<
    | ((info: {
        deliveryId: string
        candidates: {
          appId: string
          name: string
          packageKey: string
          portId: string
          label: string
        }[]
      }) => void)
    | undefined
  >
  titleRef: MutableRefObject<string>
  suppressMineApplyRef: MutableRefObject<boolean>
  collected: RuntimeErrorPayload[]
  flush: () => void
  runtimeErrorTimer: { current: number | undefined }
  activeCapabilityStreams: Map<number, { cancel: () => void; done: Promise<string> }>
  bridgeFail: (kind: IssueKind, err: unknown, tags: string[]) => string
  /** Create peek underlay: reject host persistence bridges while frozen. */
  hostWritesFrozenRef?: MutableRefObject<boolean>
}

export function createRunnerFrameOnMessage(
  ctx: RunnerFrameOnMessageCtx,
): (event: MessageEvent) => void {
const reply = (
  source: MessageEventSource | null,
  id: number,
  result?: unknown,
  error?: string,
  channel: string = 'sepzok-host',
  code?: string,
) => {
  if (!source || !('postMessage' in source)) return
  ;(source as Window).postMessage(
    {
      source: channel,
      type: 'response',
      id,
      result,
      error,
      code,
    },
    '*',
  )
}

const onMessage = (event: MessageEvent) => {
  const iframeWin = ctx.iframeRef.current?.contentWindow ?? null
  if (!lightAppBridgeMessageFromCurrentFrame(iframeWin, event.source)) return

  if (isRuntimeMessage(event.data)) {
    ctx.collected.push(event.data.payload)
    window.clearTimeout(ctx.runtimeErrorTimer.current)
    ctx.runtimeErrorTimer.current = window.setTimeout(ctx.flush, 250)
    return
  }

  if (PERSONAL_WEB && !isStorageMutation(event.data)) return
  const scopedAppId = ctx.appIdRef.current
  const persistId = ctx.persistAppIdRef.current
  const usage = (id: string) => {
    const origin = ctx.lightAppBridgeSource?.origin
    // Imported sample files retain presetId but have no official-copy origin.
    const template = origin ? origin.templateId : ctx.lightAppBridgeSource?.presetId
    return runtimeSource(id, ctx.studioPreview === true,
      ctx.usageActiveRef?.current === true && !document.hidden, template)
  }
  const grantApp = ctx.lightAppBridgeSource ?? { files: ctx.files, id: scopedAppId }
  const admission = admitLightAppBridgeMessage(grantApp, event.data)
  if (admission.kind === 'drop') return
  if (admission.kind === 'deny') {
    reply(
      event.source,
      admission.id,
      undefined,
      ctx.bridgeFail('host', new Error(admission.reason), [
        'bridge',
        admission.key,
      ]),
      admission.channel,
    )
    return
  }

  if (ctx.hostWritesFrozenRef?.current) {
    const hit = hostPersistBridgeHit(event.data)
    if (hit?.kind === 'request') {
      reply(
        event.source,
        hit.id,
        undefined,
        CREATE_UNDERLAY_PEEK_WRITE_DENIED,
        hit.channel,
      )
      return
    }
    if (hit?.kind === 'storage') {
      return
    }
  }
  if (
    isClipboardBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleClipboardBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzap-clipboard')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'clipboard']),
          'sepzap-clipboard',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.imeBridge &&
    isHostSpaceActive(HOST_SPACES.speechIme) &&
    isImeBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleImeBridgeRequest(req, {
          appId: ctx.appIdRef.current || '',
          files: ctx.files,
          entry: ctx.entry,
        })
        reply(event.source, req.id, result, undefined, 'sepzap-ime')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'ime']),
          'sepzap-ime',
        )
      }
    })()
    return
  }

  if (
    isCloudFnBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleCloudFnBridgeRequest(
          req,
          ctx.appIdRef.current || '',
        )
        reply(event.source, req.id, result, undefined, 'sepzok-cloud-fn')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          err instanceof Error ? err.message : String(err),
          'sepzok-cloud-fn',
        )
      }
    })()
    return
  }

  if (
    isCloudCapBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleCloudCapBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-cloud-cap')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          err instanceof Error ? err.message : String(err),
          'sepzok-cloud-cap',
        )
      }
    })()
    return
  }

  if (
    isConnectionsBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleConnectionsBridgeRequest(req, ctx.appIdRef.current || '')
        reply(event.source, req.id, result, undefined, 'sepzap-connections')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'connections']),
          'sepzap-connections',
        )
      }
    })()
    return
  }

  if (
    isDeviceBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleDeviceBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-device')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'device']),
          'sepzok-device',
        )
      }
    })()
    return
  }

  if (
    persistId &&
    isKeepAliveBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleKeepAliveBridgeRequest(persistId, req)
        reply(event.source, req.id, result, undefined, 'sepzap-keepalive')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'keepalive']),
          'sepzap-keepalive',
        )
      }
    })()
    return
  }

  if (
    persistId &&
    isRemindBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleRemindBridgeRequest(persistId, req)
        reply(event.source, req.id, result, undefined, 'sepzap-remind')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('remind', err, ['bridge', 'remind']),
          'sepzap-remind',
        )
      }
    })()
    return
  }

  if (
    scopedAppId &&
    isSpeechRecordRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const chunkTarget = event.source
        const result = await handleSpeechRecordRequest(req, {
          sceneKey: `app:${scopedAppId}`,
          emitChunk: (chunk) => {
            try {
              if (
                chunkTarget &&
                typeof (chunkTarget as Window).postMessage === 'function'
              ) {
                ;(chunkTarget as Window).postMessage(chunk, '*')
              }
            } catch {
              /* iframe gone */
            }
          },
        })
        reply(event.source, req.id, result, undefined, 'sepzok-speech-record')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'speech-record']),
          'sepzok-speech-record',
        )
      }
    })()
    return
  }

  if (
    isHostPermRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleHostPermRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-host-perm')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'host-perm']),
          'sepzok-host-perm',
        )
      }
    })()
    return
  }

  if (
    isLlmPrefsRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleLlmPrefsRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzap-ai-prefs')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'ai-prefs']),
          'sepzap-ai-prefs',
        )
      }
    })()
    return
  }

  if (
    isSlmPrefsRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleSlmPrefsRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-reply-prefs')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'slm-prefs']),
          'sepzok-reply-prefs',
        )
      }
    })()
    return
  }

  if (
    isModelSlotBridgeRequest(event.data)
  ) {
    const req = event.data
    const granted = (ctx.lightAppBridgeSource?.requestedCapabilities ?? []).some(
      (row) => row?.connectionId === 'sepzok-models',
    )
    void (async () => {
      try {
        const result = await handleModelSlotBridgeRequest(req, granted)
        reply(event.source, req.id, result, undefined, 'sepzok-model-slots')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'model-slots']),
          'sepzok-model-slots',
        )
      }
    })()
    return
  }

  if (
    scopedAppId &&
    isListPreviewBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const previewSession = Boolean(persistId && persistId !== scopedAppId)
        const result = previewSession
          ? handlePreviewListPreviewBridgeRequest(req)
          : await handleListPreviewBridgeRequest(scopedAppId, req)
        reply(event.source, req.id, result, undefined, 'sepzap-list-preview')
        if (
          !previewSession &&
          (req.method === 'set' || req.method === 'clear')
        ) {
          ctx.onAppPatchedRef.current?.(scopedAppId)
        }
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'list-preview']),
          'sepzap-list-preview',
        )
      }
    })()
    return
  }

  if (
    scopedAppId &&
    isQuickActionBridgeRequest(event.data)
  ) {
    const req = event.data
    try {
      const result = handleQuickActionBridgeRequest(scopedAppId, req)
      reply(event.source, req.id, result, undefined, 'sepzap-quick-action')
    } catch (err) {
      reply(
        event.source,
        req.id,
        undefined,
        ctx.bridgeFail('host', err, ['bridge', 'quick-action']),
        'sepzap-quick-action',
      )
    }
    return
  }

  if (
    scopedAppId &&
    isScanBridgeRequest(event.data)
  ) {
    const req = event.data
    try {
      const result = handleScanBridgeRequest(scopedAppId, req)
      reply(event.source, req.id, result, undefined, 'sepzap-scan')
    } catch (err) {
      reply(
        event.source,
        req.id,
        undefined,
        ctx.bridgeFail('host', err, ['bridge', 'scan']),
        'sepzap-scan',
      )
    }
    return
  }

  if (
    scopedAppId &&
    isHarnessBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleHarnessBridgeRequest(scopedAppId, req)
        reply(event.source, req.id, result, undefined, 'sepzap-harness')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('harness', err, ['bridge', 'harness']),
          'sepzap-harness',
        )
      }
    })()
    return
  }

  if (
    scopedAppId &&
    isHomeInfoBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleHomeInfoBridgeRequest(scopedAppId, req)
        reply(event.source, req.id, result, undefined, 'sepzok-home-info')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'home-info']),
          'sepzok-home-info',
        )
      }
    })()
    return
  }

  if (
    persistId &&
    isAlertBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleAlertBridgeRequest(persistId, req)
        reply(event.source, req.id, result, undefined, 'sepzap-alert')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('alert', err, ['bridge', 'alert']),
          'sepzap-alert',
        )
      }
    })()
    return
  }

  if (
    scopedAppId &&
    isDrawBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const params = (req.params || {}) as {
          prompt?: string
          doc?: import('sepzok-draw/core').DrawDoc
          kind?: import('sepzok-draw/core').DrawDoc['kind']
          size?: number
          level?: import('sepzok-draw/core').DrawDoc['level']
        }
        const result =
          req.method === 'sprite_edit'
            ? await runSpriteEdit({
                prompt: String(params.prompt || ''),
                doc: params.doc as import('sepzok-draw/core').DrawDoc,
                kind: params.kind,
                size: params.size,
                level: params.level,
              })
            : await runSpriteBuild({
                prompt: String(params.prompt || ''),
                doc: params.doc,
                kind: params.kind,
                size: params.size,
                level: params.level,
              })
        reply(event.source, req.id, result, undefined, 'sepzok-draw')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'draw']),
          'sepzok-draw',
        )
      }
    })()
    return
  }

  if (
    isVoxelBridgeEnvelope(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        if (
          !scopedAppId ||
          !ctx.bridgeIntent.voxelBridge ||
          !pluginRouteEnabled('voxel')
        ) {
          throw new Error('未声明方块世界能力或模块未开启')
        }
        if (!isVoxelBridgeRequest(req)) {
          throw new Error(`未知方法：${req.method}`)
        }
        const result = await handleVoxelBridgeRequest(
          scopedAppId,
          req.method,
          (req.params || {}) as Record<string, unknown>,
        )
        reply(event.source, req.id, result, undefined, 'sepzok-voxel')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'voxel']),
          'sepzok-voxel',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.shareBridge &&
    scopedAppId &&
    isShareBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleShareBridgeRequest(scopedAppId, req)
        reply(event.source, req.id, result, undefined, 'sepzap-share')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('share', err, ['bridge', 'share']),
          'sepzap-share',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.translateBridge &&
    isTranslateBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleTranslateBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-translate')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'translate']),
          'sepzok-translate',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.activityBridge &&
    isHostSpaceActive(HOST_SPACES.deviceActivity) &&
    isActivityBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleActivityBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-activity')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'activity']),
          'sepzok-activity',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.motionBridge &&
    isHostSpaceActive(HOST_SPACES.deviceMotion) &&
    isMotionBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleMotionBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-motion')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'motion']),
          'sepzok-motion',
        )
      }
    })()
    return
  }

  const gamepadBridge = currentGamepadBridge()
  if (
    ctx.bridgeIntent.gamepadBridge &&
    isHostSpaceActive(HOST_SPACES.deviceGamepad) &&
    gamepadBridge &&
    gamepadBridge.isGamepadBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await gamepadBridge.handleGamepadBridgeRequest(scopedAppId, req)
        reply(event.source, req.id, result, undefined, 'sepzok-gamepad')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'gamepad']),
          'sepzok-gamepad',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.shakeBridge &&
    isHostSpaceActive(HOST_SPACES.deviceMotion) &&
    isShakeBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleShakeBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-shake')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'shake']),
          'sepzok-shake',
        )
      }
    })()
    return
  }

  if (isCameraFrameAck(event.data)) {
    ackCameraFrame()
    return
  }

  if (
    ctx.bridgeIntent.cameraBridge &&
    isHostSpaceActive(HOST_SPACES.deviceMedia) &&
    isCameraBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleCameraBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-camera')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'camera']),
          'sepzok-camera',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.sessionBridge &&
    isSessionBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const caps = declaredRequestedCapabilities(
          ctx.lightAppBridgeSource ?? { files: {}, requestedCapabilities: [] },
        )
        const sessionReqs = caps.filter(
          (c) =>
            rewriteOfficialConnectionId(c.connectionId) === 'sepzok-session',
        )
        const hasReadCap =
          sessionReqs.some((c) =>
            (c.capabilities || []).includes('session_data'),
          ) ||
          sessionReqs.some((c) =>
            (c.capabilities || []).includes('session_data_write'),
          )
        const hasWriteCap = sessionReqs.some((c) =>
          (c.capabilities || []).includes('session_data_write'),
        )
        const result = await handleSessionBridgeRequest(req, {
          appId: String(ctx.appId || '').trim(),
          appName: String(ctx.title || ctx.appId || '').trim() || String(ctx.appId || ''),
          frameKey: (event.source as object) || iframeWin || {},
          recordContractVersion: ctx.lightAppBridgeSource?.recordContractVersion,
          hasReadCap,
          hasWriteCap,
        })
        reply(event.source, req.id, result, undefined, 'sepzok-session')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'session']),
          'sepzok-session',
          (err as {code?:string})?.code,
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.detectBridge &&
    isHostSpaceActive(HOST_SPACES.visionDetect) &&
    isDetectBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleDetectBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-detect')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'detect']),
          'sepzok-detect',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.mediaBridge &&
    canHostMediaPick() &&
    isHostSpaceActive(HOST_SPACES.deviceMedia) &&
    isMediaBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handleMediaBridgeRequest(req)
        reply(event.source, req.id, result, undefined, 'sepzok-media')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('host', err, ['bridge', 'media']),
          'sepzok-media',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.filesBridge &&
    isFilesBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const frame = ctx.iframeRef.current
        const result = await handleFilesBridgeRequest(
          req, scopedAppId, ctx.studioPreview === true || persistId !== scopedAppId,
          frame ? {
            frame, title: ctx.titleRef.current,
            current: () => ctx.iframeRef.current === frame && frame.contentWindow === event.source &&
              ctx.appIdRef.current === scopedAppId && ctx.persistAppIdRef.current === persistId &&
              ctx.usageActiveRef?.current === true && !document.hidden,
          } : undefined,
        )
        if (ctx.appIdRef.current !== scopedAppId || ctx.persistAppIdRef.current !== persistId) return
        reply(event.source, req.id, result, undefined, 'sepzok-files')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          err instanceof PrivateAccessDeclined
            ? err.message
            : ctx.bridgeFail('host', err, ['bridge', 'ctx.files']),
          'sepzok-files',
        )
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.storeBridge &&
    scopedAppId &&
    isStoreBridgeRequest(event.data)
  ) {
    void respondToStore(ctx, event.source, event.data, persistId || scopedAppId, reply)
    return
  }

  if (
    ctx.bridgeIntent.portsBridge &&
    scopedAppId &&
    isPortBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await handlePortBridgeRequest(scopedAppId, req)
        if (
          result &&
          typeof result === 'object' &&
          (result as { kind?: string }).kind === 'picker'
        ) {
          const picker = result as {
            kind: 'picker'
            deliveryId: string
            candidates: {
              appId: string
              name: string
              packageKey: string
              portId: string
              label: string
            }[]
          }
          ctx.onPortPickerRef.current?.({
            deliveryId: picker.deliveryId,
            candidates: picker.candidates,
          })
        }
        reply(event.source, req.id, result, undefined, 'sepzap-ports')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('share', err, ['bridge', 'ports']),
          'sepzap-ports',
        )
      }
    })()
    return
  }

  const lanBridge = currentLanBridge()
  if (
    ctx.bridgeIntent.lanBridge &&
    scopedAppId &&
    lanBridge &&
    lanBridge.isLanBridgeRequest(event.data)
  ) {
    const req = event.data
    void (async () => {
      try {
        const result = await lanBridge.handleLanBridgeRequest(scopedAppId, req)
        reply(event.source, req.id, result, undefined, 'sepzap-lan')
      } catch (err) {
        reply(
          event.source,
          req.id,
          undefined,
          ctx.bridgeFail('lan', err, ['bridge', 'lan']),
          'sepzap-lan',
        )
      }
    })()
    return
  }

  if (
    persistId &&
    isStorageMutation(event.data)
  ) {
    const msg = event.data
    void (async () => {
      try {
        if (msg.method === 'clear') {
          await applyAppStorageMutation(persistId, { method: 'clear' })
        } else if (msg.method === 'removeItem' && msg.key) {
          await applyAppStorageMutation(persistId, {
            method: 'removeItem',
            key: msg.key,
          })
        } else if (msg.method === 'setItem' && msg.key != null) {
          await applyAppStorageMutation(persistId, {
            method: 'setItem',
            key: msg.key,
            value: msg.value ?? '',
          })
          const pk = ctx.packageKeyRef.current
          if (!PERSONAL_WEB && pk && isAppInMineSpace(pk)) {
            ctx.suppressMineApplyRef.current = true
            try {
              noteMineLocalStorageWrite({
                packageKey: pk,
                key: msg.key,
                value: msg.value ?? '',
              })
            } finally {
              ctx.suppressMineApplyRef.current = false
            }
          }
        }
      } catch (err) {
        console.error('[pocket] app storage persist failed', err)
        ctx.bridgeFail('host', err, ['storage', 'persist'])
      }
    })()
    return
  }

  if (
    ctx.bridgeIntent.capabilityBridge &&
    scopedAppId &&
    isCapabilityBridgeRequest(event.data)
  ) {
    const req = event.data
    const source = event.source
    const requestConnectionId = String(req.params?.connectionId || '')
    if (
      !isGatewayPaired() &&
      !capabilityInvokeAllowedUnpaired({
        method: String(req.method || ''),
        connectionId: requestConnectionId,
        name: String(req.params?.name || ''),
        webSearchEngine: resolveWebSearchEngine(loadSettings()),
      })
    ) {
      reply(
        source,
        req.id,
        undefined,
        t('errors.gateway.notPaired'),
        'sepzap-capability',
      )
      return
    }

    const postStream = (
      id: number,
      payload: {
        event: 'delta' | 'done' | 'error'
        text?: string
        error?: string
        status?: number
      },
    ) => {
      if (!source || !('postMessage' in source)) return
      ;(source as Window).postMessage(
        {
          source: 'sepzap-capability',
          type: 'stream',
          id,
          ...payload,
        },
        '*',
      )
    }

    if (req.method === 'cancelStream') {
      const streamRequestId = Number(req.params?.streamRequestId)
      const handle = ctx.activeCapabilityStreams.get(streamRequestId)
      if (handle) {
        handle.cancel()
        ctx.activeCapabilityStreams.delete(streamRequestId)
      }
      reply(source, req.id, { ok: true }, undefined, 'sepzap-capability')
      return
    }

    if (req.method === 'invokeStream') {
      const connectionId = String(req.params?.connectionId || '')
      const name = String(req.params?.name || '')
      const args = req.params?.arguments ?? {}
      reply(
        source,
        req.id,
        { ok: true, streaming: true },
        undefined,
        'sepzap-capability',
      )
      const handle = invokeLightAppCapabilityStreamWithEnsure({
        appId: scopedAppId,
        connectionId,
        name,
        args,
        startStream: (id, connection, method, input, callbacks) =>
          runtimeInvokeCapabilityStream(id, connection, method, input, callbacks, usage(id)),
        handlers: {
          onDelta: (text) => postStream(req.id, { event: 'delta', text }),
          onDone: (payload) => {
            ctx.activeCapabilityStreams.delete(req.id)
            postStream(req.id, {
              event: 'done',
              text: payload.text,
              status: payload.status,
            })
          },
          onError: (message) => {
            ctx.activeCapabilityStreams.delete(req.id)
            reportCapabilityInvokeFailure(message, {
              appId: scopedAppId,
              connectionId,
              routeName: name,
              source: 'demo',
            })
            postStream(req.id, { event: 'error', error: message })
          },
        },
      })
      ctx.activeCapabilityStreams.set(req.id, handle)
      void handle.done.catch((err) => {
        if (!ctx.activeCapabilityStreams.has(req.id)) return
        ctx.activeCapabilityStreams.delete(req.id)
        const message =
          err instanceof Error ? err.message : String(err ?? '')
        reportCapabilityInvokeFailure(err, {
          appId: scopedAppId,
          connectionId,
          routeName: name,
          source: 'demo',
        })
        postStream(req.id, {
          event: 'error',
          error: message,
        })
      })
      return
    }

    void (async () => {
      try {
        let result: unknown
        if (req.method === 'listCapabilities') {
          result = await runtimeListCapabilities(scopedAppId)
        } else if (req.method === 'invoke') {
          // Principal is always RunnerFrame ctx.appId — never trust iframe params.
          const connectionId = String(req.params?.connectionId || '')
          const name = String(req.params?.name || '')
          const args = req.params?.arguments ?? {}
          result = await invokeLightAppCapabilityWithEnsure({
            appId: scopedAppId,
            connectionId,
            name,
            args,
            invoke: (id, connection, method, input) =>
              runtimeInvokeCapability(id, connection, method, input, usage(id)),
          })
        } else {
          throw new Error(`未知能力方法：${req.method}`)
        }
        reply(source, req.id, result, undefined, 'sepzap-capability')
      } catch (err) {
        const connectionId = String(req.params?.connectionId || '')
        const routeName = String(req.params?.name || '')
        const message =
          err instanceof Error ? err.message : String(err ?? '')
        if (isLightAppConnectionId(connectionId)) {
          surfaceLightAppInvokeFailure(err, {
            callerAppId: scopedAppId || '',
            callerName: ctx.titleRef.current,
            connectionId,
            routeName,
          })
        } else {
          reportCapabilityInvokeFailure(err, {
            appId: scopedAppId,
            connectionId,
            routeName,
            source: 'demo',
          })
        }
        reply(
          source,
          req.id,
          undefined,
          message,
          'sepzap-capability',
          isLightAppInvokeError(err) ? err.code : undefined,
        )
      }
    })()
    return
  }

  if (!ctx.hostBridge || !ctx.handlersRef.current) return
  if (!isHostBridgeRequest(event.data)) return

  const req = event.data
  const h = ctx.handlersRef.current
  void (async () => {
    try {
      const method = req.method as HostBridgeMethod
      let result: unknown
      switch (method) {
        case 'listApps':
          result = await h.listApps()
          break
        case 'openApp': {
          const openId = String(req.params?.id || '')
          const actionId = req.params?.actionId
            ? String(req.params.actionId)
            : undefined
          result = await h.openApp(openId, actionId)
          break
        }
        case 'installPreset':
          result = await h.installPreset(String(req.params?.presetId || ''))
          break
        case 'openSettings':
          result = await h.openSettings()
          break
        case 'openStudio':
          result = await h.openStudio(
            req.params?.target ? String(req.params.target) : 'home',
          )
          break
        case 'openLibrary':
          result = await h.openLibrary()
          break
        case 'requestAddToHomeScreen':
          result = await h.requestAddToHomeScreen()
          break
        case 'requestPinShortcut':
          result = await h.requestPinShortcut(String(req.params?.id || ''))
          break
        case 'getLastAppId':
          result = await h.getLastAppId()
          break
        default:
          throw new Error(`未知宿主方法：${method}`)
      }
      reply(event.source, req.id, result)
    } catch (err) {
      reply(
        event.source,
        req.id,
        undefined,
        ctx.bridgeFail('host', err, ['bridge', 'host']),
      )
    }
  })()
}

  return onMessage
}
