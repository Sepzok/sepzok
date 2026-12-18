/** Studio Agent official path: show tokens as they arrive (HTTP stream). */

import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { notifyStudioDevPrefs } from '../studio/devPrefs.ts'

export const LIVE_OUTPUT_STORAGE_KEY = 'sepzok.studio.liveOutput'

export function parseLiveOutput(raw: string | null): boolean | null {
  if (raw === '1' || raw === 'true') return true
  if (raw === '0' || raw === 'false') return false
  return null
}

/** Missing / unreadable → on (today's official default). */
export function loadLiveOutput(): boolean {
  try {
    return parseLiveOutput(hostStorageGet(LIVE_OUTPUT_STORAGE_KEY)) ?? true
  } catch {
    return true
  }
}

export function saveLiveOutput(enabled: boolean): void {
  try {
    hostStorageSet(LIVE_OUTPUT_STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    /* ignore quota */
  }
  notifyStudioDevPrefs()
}

/** Official `pocket_proxy` only. BYOK / on-device must not send `stream`. */
export function officialRequestUsesStream(input: {
  transport: string
  liveOutput: boolean
}): boolean {
  return input.transport === 'pocket_proxy' && input.liveOutput
}
