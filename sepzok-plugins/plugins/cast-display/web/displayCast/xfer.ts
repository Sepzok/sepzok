import type { PocketApp, PocketPackage } from '../../../../src/types'
import { base64ToBytes, bytesToBase64 } from '../../../../src/lib/bytes.ts'
import { toPackage } from '../../../../src/lib/exportImport.ts'

export const XFER_CHUNK_CHARS = 16_000
export const XFER_MAX_BYTES = 256 * 1024 * 1024
export const XFER_MAX_FILE_BYTES = 2_000_000_000
export const DISPLAY_STORAGE_XFER_PATH = '__sepzok/display-storage.json'

export type XferKind = 'cast' | 'file'
export type XferDirection = 'to-pc' | 'to-phone'
export type XferStatus = 'uploading' | 'ready'
export type XferEncoding = 'utf8' | 'base64'

export type XferFileMeta = {
  path: string
  bytes: number
  encoding?: XferEncoding
}

export type XferOffer = {
  uploadId: string
  kind: XferKind
  direction: XferDirection
  name: string
  appId?: string
  status: XferStatus
  files: XferFileMeta[]
  ticket: string
}

export type XferByteProgress = {
  receivedBytes: number
  totalBytes: number
  ratio: number
}

export type PackageChunkProgress = {
  receivedChunks: number
  totalChunks: number
  ratio: number
}

export function xferByteProgress(
  files: Record<string, { chunks?: Array<string | null>; total?: number; bytes?: number }>,
  status?: string,
): XferByteProgress {
  let totalBytes = 0
  let receivedBytes = 0
  for (const slot of Object.values(files || {})) {
    const bytes = Math.max(0, Number(slot.bytes) || 0)
    totalBytes += bytes
    if (status === 'ready') {
      receivedBytes += bytes
      continue
    }
    const total = Math.max(0, Number(slot.total) || 0)
    const chunks = Array.isArray(slot.chunks) ? slot.chunks : []
    if (total > 0) {
      const done = chunks.filter((row) => row != null).length
      receivedBytes += Math.round((bytes * done) / total)
    }
  }
  const ratio =
    totalBytes > 0
      ? Math.min(1, receivedBytes / totalBytes)
      : status === 'ready'
        ? 1
        : 0
  return { receivedBytes, totalBytes, ratio }
}

export function packageChunkProgress(up: {
  chunks?: Array<string | null>
  total?: number
} | null | undefined): PackageChunkProgress | null {
  if (!up) return null
  const totalChunks = Math.max(0, Number(up.total) || 0)
  const chunks = Array.isArray(up.chunks) ? up.chunks : []
  const receivedChunks = chunks.filter((row) => row != null).length
  return {
    receivedChunks,
    totalChunks,
    ratio: totalChunks > 0 ? receivedChunks / totalChunks : 0,
  }
}

export function sanitizeXferPath(raw: string): string | null {
  const path = String(raw || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim()
  if (!path || path.length > 240) return null
  if (path.includes('..') || path.includes('\0')) return null
  if (/[<>:"|?*]/.test(path)) return null
  return path
}

export function listAppXferFiles(app: PocketApp): { path: string; text: string }[] {
  const files = app.files && typeof app.files === 'object' ? app.files : {}
  const out: { path: string; text: string }[] = []
  for (const [raw, value] of Object.entries(files)) {
    const path = sanitizeXferPath(raw)
    if (!path || typeof value !== 'string') continue
    out.push({ path, text: value })
  }
  const entry = sanitizeXferPath(app.entry || 'index.html') || 'index.html'
  if (!out.some((row) => row.path === entry) && !out.some((row) => row.path === 'index.html')) {
    out.unshift({
      path: 'index.html',
      text: '<!doctype html><html><body><p></p></body></html>',
    })
  }
  return out
}

export function normalizeXferEncoding(raw: unknown): XferEncoding {
  return raw === 'base64' ? 'base64' : 'utf8'
}

export { base64ToBytes, bytesToBase64 }

export function decodeXferText(data: string, encoding?: XferEncoding): string {
  if (normalizeXferEncoding(encoding) === 'utf8') return data
  return new TextDecoder().decode(base64ToBytes(data))
}

export function decodeXferBytes(data: string, encoding?: XferEncoding): Uint8Array {
  if (normalizeXferEncoding(encoding) === 'base64') return base64ToBytes(data)
  return new TextEncoder().encode(data)
}

export function splitXferChunks(text: string, chunkChars = XFER_CHUNK_CHARS): string[] {
  const size = Math.max(1, chunkChars)
  const total = Math.max(1, Math.ceil(text.length / size))
  const chunks: string[] = []
  for (let i = 0; i < total; i += 1) {
    chunks.push(text.slice(i * size, (i + 1) * size))
  }
  return chunks
}

export function filesToPocketPackage(input: {
  name: string
  files: Record<string, string>
  entry?: string
  appId?: string
}): PocketPackage {
  const files: Record<string, string> = {}
  for (const [raw, value] of Object.entries(input.files || {})) {
    const path = sanitizeXferPath(raw)
    if (!path || typeof value !== 'string') continue
    files[path] = value
  }
  const entry =
    sanitizeXferPath(input.entry || '') ||
    (files['index.html'] ? 'index.html' : Object.keys(files)[0] || 'index.html')
  if (!files[entry] && files['index.html']) {
    /* keep */
  } else if (!files[entry]) {
    files['index.html'] = '<!doctype html><html><body><p></p></body></html>'
  }
  return {
    format: 'sepzok-app',
    version: 1,
    exportedAt: new Date().toISOString(),
    app: {
      name: String(input.name || '应用').trim() || '应用',
      description: '',
      files,
      entry: files[entry] ? entry : 'index.html',
      messages: [],
      id: input.appId,
    },
  }
}

export function appToXferManifest(app: PocketApp): {
  name: string
  appId: string
  files: XferFileMeta[]
} {
  const rows = listAppXferFiles(app)
  return {
    name: app.name,
    appId: app.id,
    files: rows.map((row) => ({
      path: row.path,
      bytes: new TextEncoder().encode(row.text).byteLength,
    })),
  }
}

export function packageFromApp(app: PocketApp): PocketPackage {
  return toPackage(app)
}
