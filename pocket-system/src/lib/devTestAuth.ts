/**
 * Unified test login + BYOK transport for loopback Vite, Android debug emulator,
 * iOS simulator Debug, and macOS Debug. Adopt/persist live in `devSession.ts` / `devLlm.ts`.
 */
import { isAndroidShell, isIosShell, isMacShell } from './a2hs.ts'
import {
  hasEmuDevSessionRpc,
  installDevSessionBridge,
  isLoopbackPageHost,
} from './devSession.ts'

export type DevTestTransport = 'vite' | 'android' | 'ios' | 'macos' | 'none'

export function resolveDevTestTransport(input?: {
  dev?: boolean
  hostname?: string
  androidShell?: boolean
  iosShell?: boolean
  macShell?: boolean
  hasEmuRpc?: boolean
}): DevTestTransport {
  const android =
    input?.androidShell ?? (typeof window !== 'undefined' && isAndroidShell())
  const ios = input?.iosShell ?? (typeof window !== 'undefined' && isIosShell())
  const mac = input?.macShell ?? (typeof window !== 'undefined' && isMacShell())
  const hasRpc =
    input?.hasEmuRpc ??
    (typeof window !== 'undefined' && hasEmuDevSessionRpc())
  if (android && hasRpc) return 'android'
  if (ios && hasRpc) return 'ios'
  if (mac && hasRpc) return 'macos'
  const dev = input?.dev ?? import.meta.env.DEV === true
  const host =
    input?.hostname ??
    (typeof location !== 'undefined' ? location.hostname : '')
  if (dev && isLoopbackPageHost(host)) return 'vite'
  return 'none'
}

/** Same bridge as `installDevSessionBridge` — preferred name for callers. */
export function installDevTestAuthBridge(): () => void {
  return installDevSessionBridge()
}

export { clearSharedDevSession } from './devSession.ts'
