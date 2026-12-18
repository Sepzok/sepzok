import { PERSONAL_WEB } from '../personalWeb.ts'
import { isIosShell } from '../a2hs.ts'
import { webTierRestricted } from '../distribution/mode.ts'

/**
 * iOS App Store shipping build: in-library light apps run at the same Web tier
 * as static PWA export (no host capability bridges).
 */
export function isIosStoreWebTier(
  env: ImportMetaEnv = import.meta.env,
): boolean {
  return PERSONAL_WEB || (isIosShell() && webTierRestricted(env))
}

/** Runtime document option keys that must stay off on iOS store Web tier. */
export const IOS_STORE_WEB_TIER_OFF_KEYS = [
  'hostBridge',
  'remindBridge',
  'keepAliveBridge',
  'homeInfoBridge',
  'alertBridge',
  'shareBridge',
  'mediaBridge',
  'filesBridge',
  'cameraBridge',
  'activityBridge',
  'motionBridge',
  'gamepadBridge',
  'sessionBridge',
  'shakeBridge',
  'translateBridge',
  'drawBridge',
  'voxelBridge',
  'portsBridge',
  'lanBridge',
  'imeBridge',
  'imePinyinBridge',
  'capabilityBridge',
  'harnessBridge',
  'deviceBridge',
  'webBridge',
  'listPreviewBridge',
  'quickActionBridge',
  'scanBridge',
  'clipboardBridge',
  'connectionsBridge',
] as const

export type RuntimeBridgeOptionBag = Record<string, unknown>

/**
 * Force Web-tier bridges off. Storage snapshot / cloudApiBase handling is
 * left to the caller (omit cloudApiBase key when desired).
 */
export function applyIosStoreWebTierOptions<T extends RuntimeBridgeOptionBag>(
  options: T,
  enabled: boolean = isIosStoreWebTier(),
): T {
  if (!enabled) return options
  const next = { ...options } as T
  for (const key of IOS_STORE_WEB_TIER_OFF_KEYS) {
    ;(next as Record<string, unknown>)[key] = false
  }
  // Do not inject cloud bridge on store Web tier.
  if ('cloudApiBase' in next) {
    delete (next as Record<string, unknown>).cloudApiBase
  }
  return next
}
