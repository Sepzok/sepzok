import { hasNativeSecureStore, nativeSecureStoreRpc } from './nativeRpc.ts'
import {
  CLOUD_REFRESH_TOKEN_KEY,
  CLOUD_REFRESH_TOKEN_KEY_PREV,
  CLOUD_SESSION_TOKEN_KEY,
  CLOUD_SESSION_TOKEN_KEY_PREV,
} from '../cloud/sessionKeys.ts'
import {
  HOST_STORAGE_CURRENT_PREFIX,
  HOST_STORAGE_PREV_PREFIX,
  hostStorageGet,
  hostStorageRemove,
  hostStorageSet,
} from '../hostStorage.ts'

export const SETTINGS_SECRET_KEY = 'sepzok.settings.v1'
export const CONNECTIONS_SECRET_KEY = 'sepzok.connections.v1'

export const SECURE_KV_KEYS = [
  SETTINGS_SECRET_KEY,
  CLOUD_SESSION_TOKEN_KEY,
  CLOUD_REFRESH_TOKEN_KEY,
  'sepzok.cloud.account.v1',
  CONNECTIONS_SECRET_KEY,
  'sepzod.settings.v1',
  CLOUD_SESSION_TOKEN_KEY_PREV,
  CLOUD_REFRESH_TOKEN_KEY_PREV,
  'sepzod.cloud.account.v1',
  'sepzod.connections.v1',
] as const

export type SecureKvKey = (typeof SECURE_KV_KEYS)[number]

const LIVE = new Set<string>(SECURE_KV_KEYS)
const PARKED_BASES = new Set([
  'sepzok.settings.v1',
  'sepzok.connections.v1',
  'sepzod.settings.v1',
  'sepzod.connections.v1',
])

export function isAllowedSecureKvKey(key: string): boolean {
  if (LIVE.has(key)) return true
  const split = key.split('::')
  if (split.length !== 2) return false
  const [base, id] = split
  if (!base || !id) return false
  if (id.includes('/') || id.includes('..')) return false
  return PARKED_BASES.has(base)
}

/** Survive OEM/update wiping native prefs. Other secrets stay native-only. */
const LS_BACKUP_KEYS = new Set<string>([
  CLOUD_SESSION_TOKEN_KEY,
  CLOUD_REFRESH_TOKEN_KEY,
  'sepzok.cloud.account.v1',
  CLOUD_SESSION_TOKEN_KEY_PREV,
  CLOUD_REFRESH_TOKEN_KEY_PREV,
  'sepzod.cloud.account.v1',
])

type SecretAdapter = {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

let testAdapter: SecretAdapter | null = null
/** Previous-gen `sepzod.*` keys already confirmed absent in this session. */
const absentLeftoverKeys = new Set<string>()

export function installSecretStoreTestAdapter(adapter: SecretAdapter | null): void {
  testAdapter = adapter
  absentLeftoverKeys.clear()
}

function assertAllowed(key: string): void {
  if (!isAllowedSecureKvKey(key)) throw new Error(`secure kv key not allowed: ${key}`)
}

function lsGet(key: string): string | null {
  try {
    return hostStorageGet(key)
  } catch {
    return null
  }
}

function lsSet(key: string, value: string): void {
  hostStorageSet(key, value)
}

function lsRemove(key: string): void {
  try {
    hostStorageRemove(key)
  } catch {
    /* ignore */
  }
}

/** Session keys keep a WebView copy; settings/connections still leave LS after native write. */
function lsMirror(key: string, value: string): void {
  if (!LS_BACKUP_KEYS.has(key)) {
    lsRemove(key)
    return
  }
  try {
    if (lsGet(key) !== value) lsSet(key, value)
  } catch {
    /* quota / private mode */
  }
}

function nativeGet(key: string): string | null {
  const env = nativeSecureStoreRpc('get', { key })
  if (env.body.missing === true) return null
  return typeof env.body.value === 'string' ? env.body.value : null
}

function nativeSet(key: string, value: string): void {
  nativeSecureStoreRpc('set', { key, value })
  const back = nativeGet(key)
  if (back !== value) {
    throw new Error('secure store write failed read-back')
  }
}

function nativeRemove(key: string): void {
  nativeSecureStoreRpc('remove', { key })
}

/** Copy LS → native. Session keys keep the WebView copy as a backup. */
function migrateFromLs(key: string): string | null {
  const fromLs = lsGet(key)
  if (fromLs == null) return null
  nativeSet(key, fromLs)
  lsMirror(key, fromLs)
  return fromLs
}

function leftoverSecretKeys(key: string): string[] {
  if (!key.startsWith(HOST_STORAGE_CURRENT_PREFIX)) return []
  const rest = key.slice(HOST_STORAGE_CURRENT_PREFIX.length)
  return [HOST_STORAGE_PREV_PREFIX + rest]
}

function hostSecretGetLeftover(key: string): string | null {
  try {
    return hostSecretGetExact(key)
  } catch {
    return null
  }
}

export function hostSecretGet(key: string): string | null {
  const hit = hostSecretGetExact(key)
  if (hit != null) return hit
  for (const leftover of leftoverSecretKeys(key)) {
    if (absentLeftoverKeys.has(leftover)) continue
    const fromLeftover = hostSecretGetLeftover(leftover)
    if (fromLeftover == null) {
      absentLeftoverKeys.add(leftover)
      continue
    }
    hostSecretSet(key, fromLeftover)
    hostSecretRemove(leftover)
    absentLeftoverKeys.add(leftover)
    return fromLeftover
  }
  return null
}

function hostSecretGetExact(key: string): string | null {
  assertAllowed(key)
  if (testAdapter) {
    try {
      const hit = testAdapter.get(key)
      if (hit != null) {
        lsMirror(key, hit)
        return hit
      }
    } catch {
      return lsGet(key)
    }
    const fromLs = lsGet(key)
    if (fromLs != null) {
      testAdapter.set(key, fromLs)
      lsMirror(key, fromLs)
      return fromLs
    }
    return null
  }
  if (hasNativeSecureStore()) {
    try {
      const hit = nativeGet(key)
      if (hit != null) {
        lsMirror(key, hit)
        return hit
      }
      return migrateFromLs(key)
    } catch {
      emitStoreUnreadable(key)
      return lsGet(key)
    }
  }
  return lsGet(key)
}

/** Journal / debug label — never the raw storage key. */
export function cloudStoreDebugReason(key: string): string {
  if (key.includes('sessionToken')) return 'session'
  if (key.includes('refreshToken')) return 'refresh'
  if (key.includes('account')) return 'account'
  return 'secret'
}

function emitStoreUnreadable(key: string): void {
  if (
    !key.startsWith('sepzok.cloud.') &&
    !key.startsWith('sepzod.cloud.')
  ) {
    return
  }
  void import('../cloud/loginDebug.ts')
    .then((m) => {
      m.reportSessionDebug({
        phase: 'store',
        code: 'store_unreadable',
        reason: cloudStoreDebugReason(key),
      })
    })
    .catch(() => {
      /* debug must not break secret reads */
    })
}

export function hostSecretSet(key: string, value: string): void {
  assertAllowed(key)
  if (testAdapter) {
    try {
      testAdapter.set(key, value)
      lsMirror(key, value)
    } catch {
      lsSet(key, value)
    }
    return
  }
  if (hasNativeSecureStore()) {
    try {
      nativeSet(key, value)
      lsMirror(key, value)
      return
    } catch {
      lsSet(key, value)
      return
    }
  }
  lsSet(key, value)
}

export function hostSecretRemove(key: string): void {
  assertAllowed(key)
  if (testAdapter) {
    try {
      testAdapter.remove(key)
    } catch {
      /* leftover native allowlist */
    }
    lsRemove(key)
    return
  }
  if (hasNativeSecureStore()) {
    try {
      nativeRemove(key)
    } catch {
      /* leftover key not in native allowlist */
    }
  }
  lsRemove(key)
}
