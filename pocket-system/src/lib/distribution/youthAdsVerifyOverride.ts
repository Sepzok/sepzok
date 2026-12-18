/**
 * DEV / debug-emulator only: turn off the minors-mode UI gate for ads verification
 * (Get points / watch-video). Memory-only; never persisted or read from URL/storage.
 */
import {
  hasEmuDevSessionRpc,
  isEmuNativeSessionEnabled,
} from '../emuSessionSupport.ts'
import { nativeEmuDevSessionRpc } from '../durableStore/nativeRpc.ts'

let overrideActive = false

function resolveViteDev(opts?: { viteDev?: boolean }): boolean {
  if (opts?.viteDev !== undefined) return opts.viteDev
  return import.meta.env.DEV === true
}

function resolveEmuNativeEnabled(opts?: { emuNativeEnabled?: boolean }): boolean {
  if (opts?.emuNativeEnabled !== undefined) return opts.emuNativeEnabled
  if (!hasEmuDevSessionRpc()) return false
  return isEmuNativeSessionEnabled(nativeEmuDevSessionRpc('get'))
}

export function youthAdsVerifyAllowed(opts?: {
  viteDev?: boolean
  emuNativeEnabled?: boolean
}): boolean {
  if (resolveViteDev(opts)) return true
  return resolveEmuNativeEnabled(opts)
}

export function isYouthAdsVerifyOverrideActive(): boolean {
  return overrideActive
}

export function setYouthAdsVerifyOverride(
  on: boolean,
  opts?: { viteDev?: boolean; emuNativeEnabled?: boolean },
): 'ok' | 'denied' {
  if (!youthAdsVerifyAllowed(opts)) return 'denied'
  overrideActive = on
  return 'ok'
}

export function resetYouthAdsVerifyOverrideForTests(): void {
  overrideActive = false
}