/**
 * Derive minimal RunView pocket.* bridge flags from app metadata (+ file markers).
 * RunnerFrame still gates share/remind/web/media by applied host plugin spaces.
 */
import type { CapabilityRequest, PocketApp } from '../../types.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import { pluginRouteEnabled } from './pluginRoutes.assembled.ts'
import { isHostSpaceActive } from './context.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import {
  hostSpacesForCapabilityRequest,
  hostSpacesForRequestedCapabilities,
} from './lightAppCapabilityMap.ts'
import { rewriteOfficialConnectionId } from './officialConnectionIds.ts'

/** Source markers that need `sepzok.capability` injected (host or gateway). */
const CAPABILITY_INVOKE_SOURCE_RE =
  /(?:sepzok|sepzod|zaoget|pocket)\.capability\.(?:invoke|listCapabilities)\b/

export interface LightAppRuntimeBridgeFlags {
  capabilityBridge: boolean
  shareBridge: boolean
  mediaBridge: boolean
  filesBridge: boolean
  storeBridge: boolean
  cameraBridge: boolean
  detectBridge: boolean
  decisionBridge: boolean
  videoBridge: boolean
  activityBridge: boolean
  motionBridge: boolean
  gamepadBridge: boolean
  shakeBridge: boolean
  translateBridge: boolean
  portsBridge: boolean
  lanBridge: boolean
  imeBridge: boolean
  imePinyinBridge: boolean
  voxelBridge: boolean
  sessionBridge: boolean
  cloudFnBridge: boolean
  cloudCapBridge: boolean
  clipboardBridge: boolean
  connectionsBridge: boolean
  harnessBridge: boolean
  deviceBridge: boolean
  remindBridge: boolean
  keepAliveBridge: boolean
  homeInfoBridge: boolean
  speechRecordBridge: boolean
  hostPermBridge: boolean
  aiPrefsBridge: boolean
  replyPrefsBridge: boolean
  modelSlotsBridge: boolean
  drawBridge: boolean
  alertBridge: boolean
  listPreviewBridge: boolean
  quickActionBridge: boolean
  scanBridge: boolean
}

function appSourceText(app: Pick<PocketApp, 'files'>): string {
  return Object.values(app.files).join('\n')
}

function sourceUsesBridge(source: string, marker: string): boolean {
  return source.includes(marker)
}

function requestsHostConnection(
  requests: PocketApp['requestedCapabilities'],
  connectionId: string,
): boolean {
  return Boolean(
    requests?.some(
      (req) => rewriteOfficialConnectionId(req.connectionId) === connectionId,
    ),
  )
}

function requestsLightAppTarget(
  requests: readonly { connectionId?: string | null }[] | null | undefined,
): boolean {
  return (requests ?? []).some((req) => {
    const id = String(req.connectionId || '').trim()
    return id.startsWith('pkg:') || id.startsWith('light:')
  })
}

/** Official host plugins (sepzok-decision / ocr / …), not default light-app / bare HTTP. */
function requestsOfficialHostPlugin(
  requests: readonly CapabilityRequest[] | null | undefined,
): boolean {
  return (requests ?? []).some((req) =>
    hostSpacesForCapabilityRequest(req).some(
      (space) =>
        space !== HOST_SPACES.lightApp && space !== HOST_SPACES.http,
    ),
  )
}

/**
 * Whether RunnerFrame may inject CAPABILITY_BRIDGE (incl. sepzok.decision / ocr / …).
 * Official host connections (sepzok-decision, sepzok-ocr, …) do not require gateway pair.
 */
export function capabilityBridgeInjectionAllowed(input: {
  appId: string | null | undefined
  app: Pick<PocketApp, 'files' | 'requestedCapabilities'> | null | undefined
  gatewayPaired: boolean
}): boolean {
  if (!input.appId) return false
  if (input.gatewayPaired) return true
  const app = input.app
  if (!app) return false
  const requests = declaredRequestedCapabilities(app)
  if (requestsLightAppTarget(requests)) return true
  if (requestsOfficialHostPlugin(requests)) return true
  return Object.values(app.files || {}).some(
    (body) => typeof body === 'string' && CAPABILITY_INVOKE_SOURCE_RE.test(body),
  )
}

export const LIGHT_APP_BRIDGE_DENIED_REASON = '未授予该桥'

export type LightAppBridgeGrantApp = Parameters<
  typeof resolveLightAppRuntimeBridgeFlags
>[0]

export function resolveLightAppRuntimeBridgeFlags(
  app: Pick<
    PocketApp,
    'files' | 'requestedCapabilities' | 'ports' | 'acceptShare' | 'acceptKeyboard'
  > & { id?: string | null },
): LightAppRuntimeBridgeFlags {
  const requests = declaredRequestedCapabilities(app)
  const hasCaps = requests.length > 0
  const source = appSourceText(app)
  const appId = typeof app.id === 'string' ? app.id.trim() : ''
  const capabilityBridge =
    hasCaps ||
    sourceUsesBridge(source, 'sepzok.capability') ||
    sourceUsesBridge(source, 'zaoget.capability') ||
    sourceUsesBridge(source, 'pocket.capability')
  const withApp = Boolean(appId)
  return {
    capabilityBridge,
    shareBridge: Boolean(app.acceptShare) || sourceUsesBridge(source, 'sepzok.share'),
    mediaBridge:
      requestsHostConnection(requests, 'sepzok-media') ||
      sourceUsesBridge(source, 'sepzok.media'),
    filesBridge:
      requestsHostConnection(requests, 'sepzok-files') ||
      sourceUsesBridge(source, 'sepzok.files'),
    storeBridge:
      requestsHostConnection(requests, 'sepzok-store'),
    cameraBridge:
      requestsHostConnection(requests, 'sepzok-camera') ||
      sourceUsesBridge(source, 'sepzok.camera'),
    detectBridge:
      requestsHostConnection(requests, 'sepzok-detect') ||
      sourceUsesBridge(source, 'sepzok.detect'),
    decisionBridge:
      requestsHostConnection(requests, 'sepzok-decision') ||
      sourceUsesBridge(source, 'sepzok.decision'),
    videoBridge:
      requestsHostConnection(requests, 'sepzok-video') ||
      sourceUsesBridge(source, 'sepzok.video'),
    activityBridge:
      requestsHostConnection(requests, 'sepzok-activity') ||
      sourceUsesBridge(source, 'sepzok.activity'),
    motionBridge:
      requestsHostConnection(requests, 'sepzok-motion') ||
      sourceUsesBridge(source, 'sepzok.motion'),
    gamepadBridge:
      requestsHostConnection(requests, 'sepzok-gamepad') ||
      sourceUsesBridge(source, 'sepzok.gamepad'),
    shakeBridge:
      requestsHostConnection(requests, 'sepzok-shake') ||
      sourceUsesBridge(source, 'sepzok.shake'),
    translateBridge:
      requestsHostConnection(requests, 'sepzok-translate') ||
      sourceUsesBridge(source, 'sepzok.translate'),
    portsBridge:
      Boolean(app.ports?.length) || sourceUsesBridge(source, 'sepzok.ports'),
    lanBridge: sourceUsesBridge(source, 'sepzok.lan'),
    imeBridge:
      sourceUsesBridge(source, 'sepzok.ime') || app.acceptKeyboard === true,
    imePinyinBridge: sourceUsesBridge(source, 'sepzok.ime.pinyin'),
    voxelBridge:
      requests.some(
        (req) =>
          rewriteOfficialConnectionId(req.connectionId) === 'sepzok-voxel' &&
          req.capabilities.includes('world'),
      ),
    sessionBridge:
      requestsHostConnection(requests, 'sepzok-session') ||
      sourceUsesBridge(source, 'sepzok.session'),
    cloudFnBridge: sourceUsesBridge(source, 'sepzok.cloud.fn'),
    cloudCapBridge: sourceUsesBridge(source, 'sepzok.cloud.capability'),
    clipboardBridge: sourceUsesBridge(source, 'sepzok.clipboard'),
    connectionsBridge: sourceUsesBridge(source, 'sepzok.connections'),
    harnessBridge: withApp,
    deviceBridge:
      isHostSpaceActive(HOST_SPACES.deviceWake) ||
      isHostSpaceActive(HOST_SPACES.deviceHaptic),
    remindBridge:
      withApp &&
      (sourceUsesBridge(source, 'sepzok.remind') ||
        isHostSpaceActive(HOST_SPACES.notifyRemind)),
    keepAliveBridge: withApp && sourceUsesBridge(source, 'sepzok.keepAlive'),
    homeInfoBridge:
      withApp &&
      (sourceUsesBridge(source, 'sepzok.home.info') ||
        sourceUsesBridge(source, 'sepzok.home')),
    speechRecordBridge: capabilityBridge,
    hostPermBridge: capabilityBridge,
    aiPrefsBridge: capabilityBridge,
    replyPrefsBridge: capabilityBridge,
    modelSlotsBridge: capabilityBridge,
    drawBridge: withApp && pluginRouteEnabled('draw'),
    alertBridge: withApp,
    listPreviewBridge: withApp,
    quickActionBridge: withApp,
    scanBridge: withApp,
  }
}

export function lightAppBridgeDeniedReason(
  app: Parameters<typeof resolveLightAppRuntimeBridgeFlags>[0],
  key: keyof LightAppRuntimeBridgeFlags,
): string | null {
  return resolveLightAppRuntimeBridgeFlags(app)[key]
    ? null
    : LIGHT_APP_BRIDGE_DENIED_REASON
}

/** Host-space gates applied on top of app intent (F2 minimal inject). */
export function resolveLightAppRuntimeDocumentOptions(
  app: Pick<
    PocketApp,
    'files' | 'requestedCapabilities' | 'ports' | 'acceptShare' | 'acceptKeyboard'
  >,
  appId: string,
): {
  capabilityBridge: boolean
  shareBridge: boolean
  mediaBridge: boolean
  filesBridge: boolean
  storeBridge: boolean
  cameraBridge: boolean
  detectBridge: boolean
  decisionBridge: boolean
  videoBridge: boolean
  activityBridge: boolean
  motionBridge: boolean
  gamepadBridge: boolean
  shakeBridge: boolean
  translateBridge: boolean
  portsBridge: boolean
  lanBridge: boolean
  imeBridge: boolean
  imePinyinBridge: boolean
  voxelBridge: boolean
  sessionBridge: boolean
  remindBridge: boolean
  keepAliveBridge: boolean
  homeInfoBridge: boolean
  webBridge: boolean
} {
  const flags = resolveLightAppRuntimeBridgeFlags(app)
  const spaces = hostSpacesForRequestedCapabilities(
    declaredRequestedCapabilities(app),
  )
  const needsWeb = spaces.includes(HOST_SPACES.webSearch)
  const source = appSourceText(app)
  return {
    capabilityBridge: flags.capabilityBridge,
    shareBridge: flags.shareBridge,
    mediaBridge:
      flags.mediaBridge && isHostSpaceActive(HOST_SPACES.deviceMedia),
    filesBridge: flags.filesBridge,
    storeBridge: flags.storeBridge && Boolean(appId),
    cameraBridge:
      flags.cameraBridge && isHostSpaceActive(HOST_SPACES.deviceMedia),
    detectBridge:
      flags.detectBridge && isHostSpaceActive(HOST_SPACES.visionDetect),
    decisionBridge:
      flags.decisionBridge && isHostSpaceActive(HOST_SPACES.decisionEngine),
    videoBridge:
      flags.videoBridge && isHostSpaceActive(HOST_SPACES.videoEdit),
    activityBridge:
      flags.activityBridge && isHostSpaceActive(HOST_SPACES.deviceActivity),
    motionBridge:
      flags.motionBridge && isHostSpaceActive(HOST_SPACES.deviceMotion),
    gamepadBridge:
      flags.gamepadBridge && isHostSpaceActive(HOST_SPACES.deviceGamepad),
    shakeBridge:
      flags.shakeBridge && isHostSpaceActive(HOST_SPACES.deviceMotion),
    translateBridge: flags.translateBridge,
    portsBridge: flags.portsBridge && Boolean(appId),
    lanBridge: flags.lanBridge && Boolean(appId),
    imeBridge: flags.imeBridge && isHostSpaceActive(HOST_SPACES.speechIme),
    imePinyinBridge:
      flags.imePinyinBridge && isHostSpaceActive(HOST_SPACES.imePinyin),
    voxelBridge: flags.voxelBridge && pluginRouteEnabled('voxel') && Boolean(appId),
    sessionBridge: flags.sessionBridge && Boolean(appId),
    remindBridge:
      Boolean(appId) &&
      (sourceUsesBridge(source, 'sepzok.remind') ||
        isHostSpaceActive(HOST_SPACES.notifyRemind)),
    keepAliveBridge:
      Boolean(appId) && sourceUsesBridge(source, 'sepzok.keepAlive'),
    homeInfoBridge:
      Boolean(appId) &&
      (sourceUsesBridge(source, 'sepzok.home.info') ||
        sourceUsesBridge(source, 'sepzok.home')),
    webBridge: needsWeb && isHostSpaceActive(HOST_SPACES.webSearch),
  }
}
