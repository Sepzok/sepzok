import type { AppFileMap, PocketApp } from '../types'
import { resolveLightAppRuntimeBridgeFlags } from '../lib/capability/lightAppRuntimeBridges.ts'

export type RunnerBridgeIntent = ReturnType<
  typeof resolveRunnerBridgeIntent
>

export function resolveRunnerBridgeIntent(opts: {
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
  files: AppFileMap
  capabilityBridge: boolean
  shareBridge: boolean
  portsBridge: boolean
  lanBridge: boolean
}) {
  const {
    lightAppBridgeSource,
    files,
    capabilityBridge,
    shareBridge,
    portsBridge,
    lanBridge,
  } = opts
  if (lightAppBridgeSource) {
    return resolveLightAppRuntimeBridgeFlags(lightAppBridgeSource)
  }
  return {
    capabilityBridge,
    shareBridge,
    mediaBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.media'),
    ),
    filesBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.files'),
    ),
    storeBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.store'),
    ),
    cameraBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.camera'),
    ),
    sessionBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.session'),
    ),
    detectBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.detect'),
    ),
    decisionBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.decision'),
    ),
    videoBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.video'),
    ),
    activityBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.activity'),
    ),
    motionBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.motion'),
    ),
    gamepadBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.gamepad'),
    ),
    shakeBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.shake'),
    ),
    translateBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.translate'),
    ),
    portsBridge,
    lanBridge,
    imeBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.ime'),
    ),
    imePinyinBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.ime.pinyin'),
    ),
    voxelBridge: Object.values(files).some(
      (body) => typeof body === 'string' && body.includes('sepzok.voxel'),
    ),
  }
}