/**
 * Shared open-app wire ids. Pure strings: no plugin and no network.
 * Beacon short codes and storage row ids stay equal on every host.
 */

const SHORT_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

/** FNV-1a 32-bit. Android and Apple beacons use this same mix. */
export function fnv1a32(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Stable 4-character code both sides can read aloud. */
export function shortCodeFromAnonymousId(anonymousId: string | null | undefined): string {
  const id = String(anonymousId || '').trim()
  if (!id) return '----'
  let n = fnv1a32(id)
  let out = ''
  for (let i = 0; i < 4; i++) {
    out += SHORT_ALPHABET[n % SHORT_ALPHABET.length]!
    n = Math.floor(n / SHORT_ALPHABET.length)
  }
  return out
}

/** Storage row id: package_key, NUL, key. */
export function storageRecordId(rec: { package_key: string; key: string }): string {
  return `${rec.package_key}\u0000${rec.key}`
}
