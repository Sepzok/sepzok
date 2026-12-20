import { isBridgeSource } from '../lib/bridgeChannel.ts'
import {
  lightAppBridgeDeniedReason,
  type LightAppBridgeGrantApp,
  type LightAppRuntimeBridgeFlags,
} from '../lib/capability/lightAppRuntimeBridges.ts'

export type LightAppBridgeAdmission =
  | { kind: 'pass' }
  | { kind: 'drop' }
  | {
      kind: 'deny'
      id: number
      channel: string
      key: keyof LightAppRuntimeBridgeFlags
      reason: string
    }

/** Only the mounted light-app iframe may talk to this host listener. */
export function lightAppBridgeMessageFromCurrentFrame(
  iframeWin: unknown,
  source: unknown,
): boolean {
  return iframeWin != null && source === iframeWin
}

const BRIDGE_GRANTS: ReadonlyArray<{
  source: string
  key: keyof LightAppRuntimeBridgeFlags
  channel: string
}> = [
  { source: 'sepzap-clipboard', key: 'clipboardBridge', channel: 'sepzap-clipboard' },
  { source: 'sepzap-ime', key: 'imeBridge', channel: 'sepzap-ime' },
  { source: 'sepzok-cloud-fn', key: 'cloudFnBridge', channel: 'sepzok-cloud-fn' },
  { source: 'sepzok-cloud-cap', key: 'cloudCapBridge', channel: 'sepzok-cloud-cap' },
  { source: 'sepzap-connections', key: 'connectionsBridge', channel: 'sepzap-connections' },
  { source: 'sepzok-device', key: 'deviceBridge', channel: 'sepzok-device' },
  { source: 'sepzap-keepalive', key: 'keepAliveBridge', channel: 'sepzap-keepalive' },
  { source: 'sepzap-remind', key: 'remindBridge', channel: 'sepzap-remind' },
  { source: 'sepzok-speech-record', key: 'speechRecordBridge', channel: 'sepzok-speech-record' },
  { source: 'sepzok-host-perm', key: 'hostPermBridge', channel: 'sepzok-host-perm' },
  { source: 'sepzap-ai-prefs', key: 'aiPrefsBridge', channel: 'sepzap-ai-prefs' },
  { source: 'sepzok-reply-prefs', key: 'replyPrefsBridge', channel: 'sepzok-reply-prefs' },
  { source: 'sepzok-model-slots', key: 'modelSlotsBridge', channel: 'sepzok-model-slots' },
  { source: 'sepzap-list-preview', key: 'listPreviewBridge', channel: 'sepzap-list-preview' },
  { source: 'sepzap-quick-action', key: 'quickActionBridge', channel: 'sepzap-quick-action' },
  { source: 'sepzap-scan', key: 'scanBridge', channel: 'sepzap-scan' },
  { source: 'sepzap-harness', key: 'harnessBridge', channel: 'sepzap-harness' },
  { source: 'sepzok-home-info', key: 'homeInfoBridge', channel: 'sepzok-home-info' },
  { source: 'sepzap-alert', key: 'alertBridge', channel: 'sepzap-alert' },
  { source: 'sepzok-draw', key: 'drawBridge', channel: 'sepzok-draw' },
  { source: 'sepzok-voxel', key: 'voxelBridge', channel: 'sepzok-voxel' },
  { source: 'sepzap-share', key: 'shareBridge', channel: 'sepzap-share' },
  { source: 'sepzok-translate', key: 'translateBridge', channel: 'sepzok-translate' },
  { source: 'sepzok-activity', key: 'activityBridge', channel: 'sepzok-activity' },
  { source: 'sepzok-motion', key: 'motionBridge', channel: 'sepzok-motion' },
  { source: 'sepzok-gamepad', key: 'gamepadBridge', channel: 'sepzok-gamepad' },
  { source: 'sepzok-shake', key: 'shakeBridge', channel: 'sepzok-shake' },
  { source: 'sepzok-camera', key: 'cameraBridge', channel: 'sepzok-camera' },
  { source: 'sepzok-session', key: 'sessionBridge', channel: 'sepzok-session' },
  { source: 'sepzok-detect', key: 'detectBridge', channel: 'sepzok-detect' },
  { source: 'sepzok-media', key: 'mediaBridge', channel: 'sepzok-media' },
  { source: 'sepzok-files', key: 'filesBridge', channel: 'sepzok-files' },
  { source: 'sepzok-store', key: 'storeBridge', channel: 'sepzok-store' },
  { source: 'sepzap-ports', key: 'portsBridge', channel: 'sepzap-ports' },
  { source: 'sepzap-lan', key: 'lanBridge', channel: 'sepzap-lan' },
  { source: 'sepzap-capability', key: 'capabilityBridge', channel: 'sepzap-capability' },
]

function denial(
  app: LightAppBridgeGrantApp,
  key: keyof LightAppRuntimeBridgeFlags,
): string | null {
  return lightAppBridgeDeniedReason(app, key)
}

function isCameraFrameAck(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  const row = data as Record<string, unknown>
  return isBridgeSource(row.source, 'sepzok-camera') && row.type === 'frame-ack'
}

function matchGrant(
  data: unknown,
): { id: number; key: keyof LightAppRuntimeBridgeFlags; channel: string } | null {
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  if (row.type !== 'request' || typeof row.id !== 'number') return null
  for (const gate of BRIDGE_GRANTS) {
    if (!isBridgeSource(row.source, gate.source)) continue
    return { id: row.id, key: gate.key, channel: gate.channel }
  }
  return null
}

/**
 * Re-check the current app's bridge flags before a request is handled.
 * Storage, runtime errors, and the host bridge are not in this table.
 */
export function admitLightAppBridgeMessage(
  app: LightAppBridgeGrantApp,
  data: unknown,
): LightAppBridgeAdmission {
  if (isCameraFrameAck(data)) {
    return denial(app, 'cameraBridge') ? { kind: 'drop' } : { kind: 'pass' }
  }
  const hit = matchGrant(data)
  if (!hit) return { kind: 'pass' }
  const reason = denial(app, hit.key)
  if (!reason) return { kind: 'pass' }
  return {
    kind: 'deny',
    id: hit.id,
    channel: hit.channel,
    key: hit.key,
    reason,
  }
}
