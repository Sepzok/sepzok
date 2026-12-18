/**
 * Pre-pair peer labels: shared short code from anonymous_id (same on both devices).
 * List ordinals and free-text display names stay off this label until pairing.
 */
import { fnv1a32, shortCodeFromAnonymousId } from '../../../src/lib/openAppWire.ts'

export { fnv1a32, shortCodeFromAnonymousId }

/**
 * When a beacon omits anonymous_id, all hosts must invent the same seed.
 * Do not use Java hashCode / Swift hashValue (they diverge or randomize).
 */
export function legacyAnonymousIdFromOrigin(origin: StringLike): string {
  const o = String(origin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!o) return 'legacy_0'
  return `legacy_${fnv1a32(o).toString(16)}`
}

/** True when the value is a wire/display short code (not an anonymous_id). */
export function isWireShortCode(code: StringLike): boolean {
  return /^[23456789A-Z]{4}$/.test(String(code || '').trim())
}

/** Wrap an already-resolved 4-char code for pre-pair UI. */
export function formatPrePairCode(
  code: StringLike,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const c = String(code || '').trim() || '----'
  return locale === 'en' ? `Nearby ${c}` : `附近 ${c}`
}

/** UI label before pair — Chinese/English product copy wraps this code. */
export function formatPrePairLabel(
  anonymousId: StringLike,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  return formatPrePairCode(shortCodeFromAnonymousId(anonymousId), locale)
}

type StringLike = string | null | undefined
