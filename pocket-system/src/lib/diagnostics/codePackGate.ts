/**
 * Shared packing gate for studio repair (full) and feedback related-files slices.
 */
import { estimateDataUrlBytes } from './userFeedback.ts'

export const CODE_PACK_FILE_OMIT_BYTES = 80 * 1024
export const CODE_PACK_DATA_URL_OMIT_BYTES = 8 * 1024

const TEXT_EXT = /\.(html?|jsx?|tsx?|mjs|cjs|css|json|md|txt|svg)$/i
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)$/i

export type CodePackOmitReason = 'binary' | 'too_large' | 'budget' | 'not_selected'

export type CodePackOmittedFile = {
  path: string
  bytes: number
  reason: CodePackOmitReason
}

export type CodePackFileSummary = {
  included: Array<{ path: string; bytes: number }>
  omitted: CodePackOmittedFile[]
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

function looksLikeDataUrl(text: string): boolean {
  return /^data:[^;]+;base64,/i.test(String(text || '').trim())
}

export function isCodePackImagePayload(path: string, text: string): boolean {
  const raw = String(text || '').trim()
  if (/^data:image\//i.test(raw)) return true
  return IMAGE_EXT.test(path) && /^data:image\//i.test(raw)
}

export function classifyCodePackFile(
  path: string,
  text: string,
): 'include' | CodePackOmittedFile {
  const raw = String(text || '')
  const bytes = looksLikeDataUrl(raw)
    ? estimateDataUrlBytes(raw)
    : utf8ByteLength(raw)
  if (isCodePackImagePayload(path, raw)) return 'include'
  if (looksLikeDataUrl(raw) && bytes > CODE_PACK_DATA_URL_OMIT_BYTES) {
    return { path, bytes, reason: 'binary' }
  }
  if (!TEXT_EXT.test(path) && looksLikeDataUrl(raw)) {
    return { path, bytes, reason: 'binary' }
  }
  if (bytes > CODE_PACK_FILE_OMIT_BYTES) {
    return { path, bytes, reason: 'too_large' }
  }
  return 'include'
}

export function summarizeCodePackFiles(
  files: Record<string, string> | undefined,
  allowPaths?: ReadonlySet<string> | null,
): CodePackFileSummary {
  const included: Array<{ path: string; bytes: number }> = []
  const omitted: CodePackOmittedFile[] = []
  for (const [path, text] of Object.entries(files || {})) {
    const name = String(path || '').trim()
    if (!name) continue
    if (allowPaths && !allowPaths.has(name)) {
      const raw = String(text || '')
      omitted.push({
        path: name,
        bytes: utf8ByteLength(raw),
        reason: 'not_selected',
      })
      continue
    }
    const raw = String(text || '')
    const verdict = classifyCodePackFile(name, raw)
    if (verdict === 'include') {
      included.push({ path: name, bytes: utf8ByteLength(raw) })
    } else {
      omitted.push(verdict)
    }
  }
  included.sort((a, b) => a.path.localeCompare(b.path))
  omitted.sort((a, b) => a.path.localeCompare(b.path))
  return { included, omitted }
}

/** Related-file paths for feedback: entry + stack/error hints + recent dirty. */
export function selectRelatedCodePaths(input: {
  entry?: string
  files?: Record<string, string>
  errorTexts?: string[]
  dirtyPaths?: string[]
  maxPaths?: number
}): Set<string> {
  const max = Math.max(1, input.maxPaths ?? 24)
  const out = new Set<string>()
  const entry = String(input.entry || '').trim()
  if (entry) out.add(entry)
  const fileKeys = Object.keys(input.files || {})
  for (const err of input.errorTexts || []) {
    const text = String(err || '')
    for (const key of fileKeys) {
      if (text.includes(key)) out.add(key)
    }
  }
  for (const path of input.dirtyPaths || []) {
    const name = String(path || '').trim()
    if (name && input.files?.[name] != null) out.add(name)
  }
  if (out.size === 0 && fileKeys.length) {
    for (const key of fileKeys.slice(0, Math.min(3, max))) out.add(key)
  }
  if (out.size > max) {
    return new Set([...out].slice(0, max))
  }
  return out
}
