import type { PickFriendlyDeviceNameOpts } from '../../../src/lib/replicaBridge.ts'
import { isWireShortCode } from './anonymousLabel.ts'

export type { PickFriendlyDeviceNameOpts }

/**
 * Labels that must never be offered as a human device name
 * (confirm field, mine circle row, claim consent).
 */
export function isTechnicalDeviceLabel(raw: string): boolean {
  const s = String(raw || '').trim()
  if (!s) return true
  if (/^https?:\/\//i.test(s)) return true
  if (/^(anon_|legacy_|cloud:)/i.test(s)) return true
  if (/^[0-9a-f]{16,}$/i.test(s)) return true
  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      s,
    )
  ) {
    return true
  }
  // host:port / IPv4 dial strings without a friendly word
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(s)) return true
  if (/^[a-z0-9.-]+:\d{2,5}$/i.test(s) && !/\s/.test(s)) return true
  return false
}

/**
 * First human-usable label, or fallback (default empty).
 * Never returns origins, anon_/hex ids, or rejected ids.
 */
export function pickFriendlyDeviceName(
  opts: PickFriendlyDeviceNameOpts = {},
): string {
  const reject = new Set(
    (opts.rejectIds || [])
      .map((x) => String(x || '').trim())
      .filter(Boolean),
  )
  const skipShort = opts.skipShortCode === true
  for (const raw of opts.candidates || []) {
    const s = String(raw || '').trim().slice(0, 64)
    if (!s) continue
    if (reject.has(s)) continue
    if (isTechnicalDeviceLabel(s)) continue
    if (skipShort && isWireShortCode(s)) continue
    // 「附近 ABCD」list chrome — not a keep-as-name label
    if (/^附近\s+[23456789A-Z]{4}$/u.test(s)) continue
    if (/^Nearby\s+[23456789A-Z]{4}$/i.test(s)) continue
    return s
  }
  const fb = String(opts.fallback || '').trim().slice(0, 64)
  if (!fb || isTechnicalDeviceLabel(fb) || reject.has(fb)) return ''
  return fb
}
