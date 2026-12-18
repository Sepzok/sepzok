/**
 * Studio mount visibility — keep agent preview alive while parked off-screen.
 */
import type { HudPlainPhase } from '../studioHudPlain.ts'
import { isStudioSessionLive, type StudioLiveSnapshot } from './session.ts'

export type StudioHostParkMode = 'foreground' | 'offscreen' | 'none'

export function resolveStudioHostParkMode(input: {
  isForeground: boolean
  snapshot: StudioLiveSnapshot | null
}): StudioHostParkMode {
  if (input.isForeground) return 'foreground'
  if (isStudioSessionLive(input.snapshot)) return 'offscreen'
  return 'none'
}

/**
 * Keep listed sessions mounted until `dropSession` removes the map entry.
 * Do not unmount on the view-change → park gap: that aborts a live Agent.
 */
export function shouldMountStudioSession(_input: {
  parked: boolean
  isForeground: boolean
}): boolean {
  return true
}

export function listForegroundStudioAppId(input: {
  viewIsStudio: boolean
  activeAppId: string | null
}): string | null {
  return input.viewIsStudio ? input.activeAppId : null
}

export type { HudPlainPhase }
