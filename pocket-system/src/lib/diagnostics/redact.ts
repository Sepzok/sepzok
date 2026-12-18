import { CLOUD_SESSION_STORAGE_KEYS } from '../cloud/sessionKeys.ts'

const SECRET_KEY =
  /(api[_-]?key|authorization|password|passwd|secret|token|access[_-]?key|bearer)/i

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Fresh regex so `.test` cannot keep `lastIndex` across calls. */
function cloudSessionKeyPattern(flags: string): RegExp {
  const alts = CLOUD_SESSION_STORAGE_KEYS.map(escapeRegExp).join('|')
  return new RegExp(
    `["']?(?:${alts})["']?(?:\\s*[:=]\\s*(?:"[^"]*"|'[^']*'|[^\\s,}\\]]+))?`,
    flags,
  )
}

/** Host storage keys for the signed-in cloud session. Must not appear in backups. */
export function containsCloudSessionStorageKey(text: string): boolean {
  return CLOUD_SESSION_STORAGE_KEYS.some((key) => text.includes(key))
}

export function redactCloudSessionStorageKeys(input: string): string {
  if (!input) return input
  return input.replace(cloudSessionKeyPattern('g'), '[REDACTED]')
}

/** Replace obvious secrets in a free-form string. */
export function redactText(input: string): string {
  if (!input) return input
  let out = input
  // Bearer / basic auth headers
  out = out.replace(
    /(authorization\s*[:=]\s*)(["']?)(bearer\s+)?[^\s"'\\]+/gi,
    '$1$2$3[REDACTED]',
  )
  // Common key=value / JSON "key":"value"
  out = out.replace(
    /(["']?(?:api[_-]?key|password|passwd|secret|token|access[_-]?key)["']?\s*[:=]\s*)(["']?)[^"'\\,\s}]+/gi,
    '$1$2[REDACTED]',
  )
  // sk-… style keys
  out = out.replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED]')
  // Key names remain after the token= rule (`sessionToken=…` → `sessionToken=[REDACTED]`).
  out = redactCloudSessionStorageKeys(out)
  return out
}

export function redactDeep(value: unknown): unknown {
  if (typeof value === 'string') return redactText(value)
  if (Array.isArray(value)) return value.map(redactDeep)
  if (!value || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (containsCloudSessionStorageKey(k)) continue
    if (SECRET_KEY.test(k)) {
      out[k] = typeof v === 'string' && v ? '[REDACTED]' : v == null ? v : '[REDACTED]'
      continue
    }
    out[k] = redactDeep(v)
  }
  return out
}
