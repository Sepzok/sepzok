/**
 * Host localStorage keys: write sepzok.*, read sepzok.* then one shipped
 * leftover sepzod.*. On leftover hit: migrate to current and delete leftover.
 * One-way. Do not dual-write. Do not mkdir-style "empty new key covers old".
 */

export const HOST_STORAGE_CURRENT_PREFIX = 'sepzok.'
/** Shipped leftover generation (partial rename still in the wild). */
export const HOST_STORAGE_PREV_PREFIX = 'sepzod.'

const READ_PREFIXES = [
  HOST_STORAGE_CURRENT_PREFIX,
  HOST_STORAGE_PREV_PREFIX,
] as const

function restAfterKnownPrefix(key: string): string | null {
  for (const prefix of READ_PREFIXES) {
    if (key.startsWith(prefix)) return key.slice(prefix.length)
  }
  return null
}

export function hostStorageCurrentKey(key: string): string {
  const rest = restAfterKnownPrefix(key)
  if (rest == null) return key
  return HOST_STORAGE_CURRENT_PREFIX + rest
}

/** @deprecated Prefer HOST_STORAGE_PREV_PREFIX; kept for callers naming "legacy". */
export function hostStorageLegacyKey(key: string): string {
  const rest = restAfterKnownPrefix(key)
  if (rest == null) return key
  return HOST_STORAGE_PREV_PREFIX + rest
}

function hostStorageReadKeys(key: string): string[] {
  const current = hostStorageCurrentKey(key)
  const rest = restAfterKnownPrefix(current)
  if (rest == null) return [current]
  return READ_PREFIXES.map((prefix) => prefix + rest)
}

function lsGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function lsSet(key: string, value: string): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(key, value)
}

function lsRemove(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(key)
  } catch {
    /* private mode */
  }
}

/**
 * Current key first; one leftover if missing.
 * Leftover hits migrate to current and drop the leftover key.
 */
export function hostStorageGet(key: string): string | null {
  const current = hostStorageCurrentKey(key)
  const hitCurrent = lsGet(current)
  if (hitCurrent != null) return hitCurrent
  const rest = restAfterKnownPrefix(current)
  if (rest == null) return null
  const leftover = HOST_STORAGE_PREV_PREFIX + rest
  const hitLeftover = lsGet(leftover)
  if (hitLeftover == null) return null
  lsSet(current, hitLeftover)
  lsRemove(leftover)
  return hitLeftover
}

/** Write only sepzod.*. Does not delete leftover keys (use Get to migrate). */
export function hostStorageSet(key: string, value: string): void {
  lsSet(hostStorageCurrentKey(key), value)
}

/** Remove the current key. Also drop leftover so an explicit clear is not a no-op. */
export function hostStorageRemove(key: string): void {
  for (const candidate of hostStorageReadKeys(key)) lsRemove(candidate)
}

export function isHostStorageKey(key: string): boolean {
  return READ_PREFIXES.some((prefix) => key.startsWith(prefix))
}

export function listHostStorageKeys(): string[] {
  const keys: string[] = []
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && isHostStorageKey(key)) keys.push(key)
    }
  } catch {
    throw new Error('localStorage-unavailable')
  }
  return keys
}
