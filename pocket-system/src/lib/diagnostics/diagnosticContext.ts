/**
 * Shared device and channel context for online diagnostic packs.
 * Single source for `platform` + `channelId` across the diagnostic,
 * user feedback, app report, and studio repair packs.
 */
import { activeChannelId } from '../capability/query.ts'

export type DiagnosticPlatform = 'android' | 'ios' | 'macos' | 'web' | 'node'

export function detectDiagnosticPlatform(): DiagnosticPlatform {
  if (typeof window === 'undefined') return 'node'
  if (window.SepzokAndroid) return 'android'
  if (window.SepzokIos) return 'ios'
  if (window.SepzokMac) return 'macos'
  return 'web'
}

/**
 * Shipping channel of the running build (e.g. `android-cn-sideload`,
 * `ios-intl-store`, `web-oss-x`). Empty when the build has no channel
 * (kernel boot, dev server). Identifies the app build only, not the user.
 */
export function diagnosticChannelId(): string {
  return activeChannelId()
}
