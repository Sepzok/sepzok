/**
 * Whether Settings / AiHub may show bring-your-own AI (Base URL + key forms).
 * PreferOfficialCloud is routing preference only — it must not hide BYOK when
 * the edition allows it. When the edition disallows it, BYOK stays
 * unavailable regardless of storage / geek mode.
 */

import { getUserMode } from './index.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { byokCapabilityOn } from '../distribution/mode.ts'

const STORAGE_KEY = 'sepzok.ai.byokUi'

export type ByokUiUnlockOpts = {
  byokUiEnabled?: boolean
  officialAiAvailable?: boolean
}

/** Edition gate for bring-your-own AI. */
export function isByokShippingAllowed(env?: ImportMetaEnv): boolean {
  return byokCapabilityOn(env)
}

function readStoredByokUi(): boolean | null {
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (raw === '1') return true
    if (raw === '0') return false
    return null
  } catch {
    return null
  }
}

/**
 * Explicit opt-in / geek mode, or default visible — only when `ai.byok` is on.
 * An explicit `'0'` stays off (user hid BYOK).
 */
export function isByokUiEnabled(): boolean {
  if (!isByokShippingAllowed()) return false
  const stored = readStoredByokUi()
  if (stored !== null) return stored
  if (getUserMode() === 'geek') {
    try {
      hostStorageSet(STORAGE_KEY, '1')
    } catch {
      /* ignore */
    }
    return true
  }
  // Official-first must not hide BYOK — equal weight in AI hub.
  return true
}

export function setByokUiEnabled(on: boolean): void {
  if (!isByokShippingAllowed()) {
    try {
      hostStorageSet(STORAGE_KEY, '0')
    } catch {
      /* ignore */
    }
    return
  }
  try {
    hostStorageSet(STORAGE_KEY, on ? '1' : '0')
  } catch {
    /* ignore */
  }
}

/** True when BYOK channel rows / endpoint forms may appear in the AI hub. */
export function isByokUiUnlocked(opts?: ByokUiUnlockOpts): boolean {
  if (!isByokShippingAllowed()) return false
  const enabled = opts?.byokUiEnabled ?? isByokUiEnabled()
  // PreferOfficialCloud / official availability must not hide BYOK.
  void opts?.officialAiAvailable
  return enabled
}
