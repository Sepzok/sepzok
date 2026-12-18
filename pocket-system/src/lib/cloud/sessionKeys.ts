import {
  HOST_STORAGE_CURRENT_PREFIX,
  HOST_STORAGE_PREV_PREFIX,
} from '../hostStorage.ts'

const SESSION_SUFFIXES = ['cloud.sessionToken', 'cloud.refreshToken'] as const

function keysForPrefix(prefix: string): string[] {
  return SESSION_SUFFIXES.map((suffix) => `${prefix}${suffix}`)
}

/** Live secure-store names. prefs.ts and secureKv.ts both use these. */
export const CLOUD_SESSION_TOKEN_KEY = `${HOST_STORAGE_CURRENT_PREFIX}cloud.sessionToken`
export const CLOUD_REFRESH_TOKEN_KEY = `${HOST_STORAGE_CURRENT_PREFIX}cloud.refreshToken`
export const CLOUD_SESSION_TOKEN_KEY_PREV = `${HOST_STORAGE_PREV_PREFIX}cloud.sessionToken`
export const CLOUD_REFRESH_TOKEN_KEY_PREV = `${HOST_STORAGE_PREV_PREFIX}cloud.refreshToken`

/**
 * Spellings that show up in older backup and diagnostic text.
 * Storage does not read these. Sanitizers still drop them so an imported
 * document cannot carry a session token under a retired name.
 */
const SCRUB_PREFIXES = ['sepzap.', 'zaoget.', 'pocket.'] as const

/** Every cloud session key spelling a sanitizer must recognize. */
export const CLOUD_SESSION_STORAGE_KEYS: readonly string[] = [
  ...keysForPrefix(HOST_STORAGE_CURRENT_PREFIX),
  ...keysForPrefix(HOST_STORAGE_PREV_PREFIX),
  ...SCRUB_PREFIXES.flatMap((prefix) => keysForPrefix(prefix)),
]
