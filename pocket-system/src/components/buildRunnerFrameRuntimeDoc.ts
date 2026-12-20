import type { AppFileMap, PocketApp } from '../types'
import { getCloudApiBase } from '../lib/cloud/index.ts'
import { isHostSpaceActive } from '../lib/capability/context.ts'
import { HOST_SPACES } from '../lib/capability/hostPlugins.ts'
import {
  capabilityBridgeInjectionAllowed,
  resolveLightAppRuntimeDocumentOptions,
} from '../lib/capability/lightAppRuntimeBridges.ts'
import { applyIosStoreWebTierOptions } from '../lib/webPwa/iosStoreWebTier.ts'
import { canHostMediaPick } from '../lib/runtime/mediaBridgeHost.ts'
import { isGatewayPaired } from '../lib/gateway/client'
import { pluginRouteEnabled } from '../lib/capability/pluginRoutes.assembled.ts'

export type RunnerRuntimeDocInput = {
  hostBridge: boolean
  appId: string | undefined
  title: string
  files: AppFileMap
  injectedStorage: Record<string, string> | undefined
  surface: 'run' | 'widget'
  capabilityBridge: boolean
  shareBridge: boolean
  portsBridge: boolean
  lanBridge: boolean
  lightAppBridgeSource?: Pick<
    PocketApp,
    | 'files'
    | 'requestedCapabilities'
    | 'ports'
    | 'acceptShare'
    | 'acceptKeyboard'
    | 'pairRole'
    | 'packageKey'
  >
}

export function buildRunnerFrameRuntimeTierOptions(
  input: RunnerRuntimeDocInput,
) {
  const {
    hostBridge,
    appId,
    files,
    injectedStorage,
    surface,
    capabilityBridge,
    shareBridge,
    portsBridge,
    lanBridge,
    lightAppBridgeSource,
  } = input
  const derivedBridges = lightAppBridgeSource
    ? resolveLightAppRuntimeDocumentOptions(lightAppBridgeSource, appId ?? '')
    : null
  const capabilityAllowed = capabilityBridgeInjectionAllowed({
    appId,
    app: lightAppBridgeSource,
    gatewayPaired: isGatewayPaired(),
  })
  return applyIosStoreWebTierOptions({
    hostBridge,
appId,
storageSnapshot: injectedStorage,
// Always pass (including null) so light apps can call getApiBase and
// never show a typed pocket-api URL field.
cloudApiBase: getCloudApiBase(),
remindBridge: derivedBridges
  ? derivedBridges.remindBridge
  : Boolean(appId) && isHostSpaceActive(HOST_SPACES.notifyRemind),
keepAliveBridge:
  surface !== 'widget' &&
  (derivedBridges
    ? derivedBridges.keepAliveBridge
    : Boolean(appId) &&
      Object.values(files).some(
        (body) =>
          typeof body === 'string' &&
          body.includes('sepzok.keepAlive'),
      )),
surface,
listPreviewBridge: Boolean(appId),
quickActionBridge: Boolean(appId),
scanBridge: Boolean(appId),
homeInfoBridge: derivedBridges
  ? derivedBridges.homeInfoBridge
  : Boolean(appId) &&
    Object.values(files).some(
      (body) =>
        typeof body === 'string' &&
        (body.includes('sepzok.home.info') ||
          body.includes('sepzok.home')),
    ),
alertBridge: Boolean(appId),
shareBridge: derivedBridges
  ? derivedBridges.shareBridge &&
    Boolean(appId) &&
    isHostSpaceActive(HOST_SPACES.shareSend)
  : shareBridge &&
    Boolean(appId) &&
    isHostSpaceActive(HOST_SPACES.shareSend),
mediaBridge:
  canHostMediaPick() &&
  (derivedBridges
    ? derivedBridges.mediaBridge
    : isHostSpaceActive(HOST_SPACES.deviceMedia) &&
      Object.values(files).some(
        (body) =>
          typeof body === 'string' && body.includes('sepzok.media'),
      )),
filesBridge: derivedBridges
  ? derivedBridges.filesBridge
  : Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.files'),
    ),
storeBridge: derivedBridges?.storeBridge ?? false,
cameraBridge: derivedBridges
  ? derivedBridges.cameraBridge
  : isHostSpaceActive(HOST_SPACES.deviceMedia) &&
    Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.camera'),
    ),
sessionBridge: derivedBridges
  ? derivedBridges.sessionBridge
  : Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.session'),
    ),
activityBridge: derivedBridges
  ? derivedBridges.activityBridge
  : isHostSpaceActive(HOST_SPACES.deviceActivity) &&
    Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.activity'),
    ),
motionBridge: derivedBridges
  ? derivedBridges.motionBridge
  : isHostSpaceActive(HOST_SPACES.deviceMotion) &&
    Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.motion'),
    ),
gamepadBridge: derivedBridges
  ? derivedBridges.gamepadBridge
  : isHostSpaceActive(HOST_SPACES.deviceGamepad) &&
    Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.gamepad'),
    ),
shakeBridge: derivedBridges
  ? derivedBridges.shakeBridge
  : isHostSpaceActive(HOST_SPACES.deviceMotion) &&
    Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.shake'),
    ),
translateBridge: derivedBridges
  ? derivedBridges.translateBridge
  : Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.translate'),
    ),
drawBridge: Boolean(appId) && pluginRouteEnabled('draw'),
voxelBridge: derivedBridges
  ? derivedBridges.voxelBridge
  : Boolean(appId) &&
    pluginRouteEnabled('voxel') &&
    Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.voxel'),
    ),
portsBridge: derivedBridges
  ? derivedBridges.portsBridge
  : portsBridge && Boolean(appId),
lanBridge: derivedBridges
  ? derivedBridges.lanBridge
  : lanBridge && Boolean(appId),
imeBridge: derivedBridges
  ? derivedBridges.imeBridge
  : isHostSpaceActive(HOST_SPACES.speechIme) &&
    Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.ime'),
    ),
imePinyinBridge: derivedBridges
  ? derivedBridges.imePinyinBridge
  : isHostSpaceActive(HOST_SPACES.imePinyin) &&
    Object.values(files).some(
      (body) =>
        typeof body === 'string' && body.includes('sepzok.ime.pinyin'),
    ),
capabilityBridge: derivedBridges
  ? derivedBridges.capabilityBridge && capabilityAllowed
  : capabilityBridge && capabilityAllowed,
harnessBridge: Boolean(appId),
deviceBridge:
  isHostSpaceActive(HOST_SPACES.deviceWake) ||
  isHostSpaceActive(HOST_SPACES.deviceHaptic),
webBridge: derivedBridges
  ? derivedBridges.webBridge &&
    derivedBridges.capabilityBridge &&
    Boolean(appId) &&
    isGatewayPaired()
  : isHostSpaceActive(HOST_SPACES.webSearch),
  })
}
