/**
 * Reset host UI / settings keys so a device can experience factory defaults.
 * Wipes every `sepzok.*` and leftover `zaoget.*` / `pocket.*` localStorage key except a small
 * keep-list (login, pairing, invite, diagnostics journal, sent feedback notes).
 * Installed apps stay in the on-device app library.
 *
 * New preference keys are reset automatically. New credential/session keys
 * must be added to KEEP_HOST_SETTING_KEYS.
 */

import { getCloudSessionToken, saveCloudUiPrefs } from './cloud/prefs.ts'
import { hostSecretRemove } from './durableStore/secureKv.ts'
import { isHostStorageKey, listHostStorageKeys } from './hostStorage.ts'

/** Keys that are not “settings” — wiping them would lock the user out or drop logs. */
export const KEEP_HOST_SETTING_KEYS: readonly string[] = [
  'sepzok.cloud.sessionToken',
  'sepzok.cloud.refreshToken',
  'sepzok.cloud.accessIssuedAt',
  'sepzok.cloud.account.v1',
  'sepzok.cloud.diagnosticConsentToken',
  'sepzok.cloud.service.v1',
  'sepzok.cloud.backendSessions.v1',
  'sepzok.inviteGate.v1',
  'sepzok.gateway.v1',
  'sepzok.diagnostics.journal.v1',
  'sepzok.userFeedback.sent.v1',
  'zaoget.cloud.sessionToken',
  'zaoget.cloud.refreshToken',
  'zaoget.cloud.accessIssuedAt',
  'zaoget.cloud.account.v1',
  'zaoget.cloud.diagnosticConsentToken',
  'zaoget.cloud.service.v1',
  'zaoget.cloud.backendSessions.v1',
  'zaoget.inviteGate.v1',
  'zaoget.gateway.v1',
  'zaoget.diagnostics.journal.v1',
  'zaoget.userFeedback.sent.v1',
  'pocket.cloud.sessionToken',
  'pocket.cloud.refreshToken',
  'pocket.cloud.accessIssuedAt',
  'pocket.cloud.account.v1',
  'pocket.cloud.diagnosticConsentToken',
  'pocket.cloud.service.v1',
  'pocket.cloud.backendSessions.v1',
  'pocket.inviteGate.v1',
  'pocket.gateway.v1',
  'pocket.diagnostics.journal.v1',
  'pocket.userFeedback.sent.v1',
]

const KEEP = new Set(KEEP_HOST_SETTING_KEYS)

export function listPocketLocalStorageKeys(): string[] {
  return listHostStorageKeys()
}

/** Current keys plus leftover generations reset still has to see. */
function listResetKeys(): string[] {
  const keys: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (!key) continue
      if (
        isHostStorageKey(key) ||
        key.startsWith('pocket.') ||
        key.startsWith('zaoget.')
      ) {
        keys.push(key)
      }
    }
  } catch {
    throw new Error('localStorage-unavailable')
  }
  return keys
}

function defaultReload(): void {
  window.location.reload()
}

export function resetHostSettings(opts?: { reload?: () => void }): string[] {
  const keys = listResetKeys()
  let hadSession = false
  try {
    hadSession = Boolean(getCloudSessionToken())
  } catch {
    throw new Error('localStorage-unavailable')
  }

  const removed: string[] = []
  try {
    for (const key of keys) {
      if (KEEP.has(key)) continue
      localStorage.removeItem(key)
      removed.push(key)
    }
  } catch {
    throw new Error('localStorage-unavailable')
  }

  hostSecretRemove('sepzok.settings.v1')
  hostSecretRemove('sepzok.connections.v1')
  try {
    hostSecretRemove('zaoget.settings.v1')
    hostSecretRemove('zaoget.connections.v1')
    hostSecretRemove('pocket.settings.v1')
    hostSecretRemove('pocket.connections.v1')
  } catch {
    /* leftover keys may be disallowed after migration */
  }

  if (hadSession) {
    saveCloudUiPrefs({
      enabled: true,
      privacyAccepted: true,
      userMode: 'standard',
    })
  }

  const reload = opts?.reload ?? defaultReload
  reload()
  return removed
}
