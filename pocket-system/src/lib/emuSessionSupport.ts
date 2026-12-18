import { isAndroidShell, isIosShell, isMacShell } from './a2hs.ts'

export function hasEmuDevSessionRpc(): boolean {
  if (typeof window === 'undefined') return false
  if (
    isAndroidShell() &&
    typeof window.SepzokAndroid?.emuDevSessionRpc === 'function'
  ) {
    return true
  }
  if (
    isIosShell() &&
    typeof window.SepzokIos?.emuDevSessionRpc === 'function'
  ) {
    return true
  }
  return (
    isMacShell() && typeof window.SepzokMac?.emuDevSessionRpc === 'function'
  )
}

/** Native get on release / physical phone returns `disabled`. */
export function isEmuNativeSessionEnabled(
  env: { body?: { error?: string } } | null | undefined,
): boolean {
  return Boolean(env && env.body?.error !== 'disabled')
}
