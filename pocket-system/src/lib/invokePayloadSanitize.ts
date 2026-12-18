/**
 * Host-side scrub for light-app invoke / quickAction payloads.
 * Does not stop a provider from eval()ing its own strings; it makes
 * innerHTML and location = args.url inert for caller-supplied values.
 */

const MAX_DEPTH = 8
const URL_KEYS = new Set(['url', 'href', 'link'])
const IMAGE_URL_KEYS = new Set(['dataurl', 'src'])

function foldScheme(raw: string): string {
  return raw.replace(/[\s\0\u200b]/g, '').toLowerCase()
}

export function isDangerousInvokeScheme(raw: string): boolean {
  const folded = foldScheme(raw)
  return (
    folded.startsWith('javascript:') ||
    folded.startsWith('vbscript:') ||
    folded.startsWith('livescript:') ||
    folded.startsWith('data:text/html') ||
    folded.startsWith('data:text/javascript') ||
    folded.startsWith('data:application/javascript') ||
    folded.startsWith('data:application/x-javascript')
  )
}

function isHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim())
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/** Raster only — `data:image/svg+xml` can run script if used as a document URL. */
const RASTER_DATA_IMAGE =
  /^data:image\/(?:png|jpe?g|gif|webp|bmp|avif|x-icon|vnd\.microsoft\.icon)(?:;|,)/

function isImageDataUrl(raw: string): boolean {
  return RASTER_DATA_IMAGE.test(foldScheme(raw))
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/?\s*[a-zA-Z][^>]*>?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function sanitizeString(raw: string, key?: string): string {
  const keyFold = (key || '').toLowerCase()
  if (IMAGE_URL_KEYS.has(keyFold)) {
    const trimmed = raw.trim()
    if (isImageDataUrl(trimmed) || isHttpUrl(trimmed)) return trimmed
    return ''
  }
  if (URL_KEYS.has(keyFold)) {
    const trimmed = raw.trim()
    if (!isHttpUrl(trimmed)) return ''
    return new URL(trimmed).toString()
  }
  if (isDangerousInvokeScheme(raw)) return ''
  return stripHtmlTags(raw)
}

function asRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return raw as Record<string, unknown>
}

export function sanitizeInvokeValue(
  value: unknown,
  key?: string,
  depth = 0,
): unknown {
  if (depth > MAX_DEPTH) return undefined
  if (typeof value === 'string') return sanitizeString(value, key)
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) {
    return value
  }
  if (Array.isArray(value)) {
    return value.map((row) => sanitizeInvokeValue(row, key, depth + 1))
  }
  if (typeof value !== 'object') return undefined
  const out: Record<string, unknown> = {}
  for (const [nextKey, nextVal] of Object.entries(value as Record<string, unknown>)) {
    out[nextKey] = sanitizeInvokeValue(nextVal, nextKey, depth + 1)
  }
  return out
}

export function sanitizeInvokePayload(raw: unknown): Record<string, unknown> {
  const cleaned = sanitizeInvokeValue(asRecord(raw), undefined, 0)
  return asRecord(cleaned)
}
