import type { PocketApp } from '../../../../src/types'
import type { DisplayClient, DisplayUploadProgress } from './api.ts'
import { getAppStorageSnapshot } from '../../../../src/lib/db.ts'
import { sanitizeDisplayStorage } from './storage.ts'
import {
  bytesToBase64,
  decodeXferBytes,
  DISPLAY_STORAGE_XFER_PATH,
  listAppXferFiles,
  normalizeXferEncoding,
  type XferByteProgress,
  type XferFileMeta,
  type XferKind,
  type XferOffer,
} from './xfer.ts'

export type XferWatch = XferByteProgress & {
  direction: 'to-pc' | 'to-phone'
  status: 'uploading' | 'ready'
}

export function asXferProgress(raw: unknown): XferWatch | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (row.status !== 'uploading' && row.status !== 'ready') return null
  const receivedBytes = Math.max(0, Number(row.receivedBytes) || 0)
  const totalBytes = Math.max(0, Number(row.totalBytes) || 0)
  return {
    direction: row.direction === 'to-phone' ? 'to-phone' : 'to-pc',
    status: row.status,
    receivedBytes,
    totalBytes,
    ratio:
      totalBytes > 0
        ? Math.min(1, receivedBytes / totalBytes)
        : row.status === 'ready'
          ? 1
          : 0,
  }
}

export function asXferOffer(raw: unknown): XferOffer | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (row.status !== 'ready') return null
  const files = Array.isArray(row.files)
    ? row.files
        .map((item) => {
          if (!item || typeof item !== 'object') return null
          const file = item as Record<string, unknown>
          const path = String(file.path || '')
          if (!path) return null
          const meta: XferFileMeta = {
            path,
            bytes: Number(file.bytes) || 0,
            encoding: normalizeXferEncoding(file.encoding),
          }
          return meta
        })
        .filter((item): item is XferFileMeta => Boolean(item))
    : []
  return {
    uploadId: String(row.uploadId || ''),
    kind: row.kind as XferKind,
    direction: row.direction === 'to-phone' ? 'to-phone' : 'to-pc',
    name: String(row.name || ''),
    appId: row.appId != null ? String(row.appId) : undefined,
    status: 'ready',
    files,
    ticket: String(row.ticket || ''),
  }
}

export async function publishAppXfer(
  client: DisplayClient,
  input: {
    code: string
    claimToken: string
    app: PocketApp
    kind: 'cast'
    onProgress?: (progress: DisplayUploadProgress) => void
  },
): Promise<void> {
  const rows = listAppXferFiles(input.app)
  if (input.kind === 'cast') {
    let storage = {}
    try {
      storage = sanitizeDisplayStorage(await getAppStorageSnapshot(input.app.id))
    } catch {
      storage = {}
    }
    rows.push({
      path: DISPLAY_STORAGE_XFER_PATH,
      text: JSON.stringify(storage),
    })
  }
  const manifest = {
    name: input.app.name,
    appId: input.app.id,
    files: rows.map((row) => ({
      path: row.path,
      bytes: new TextEncoder().encode(row.text).byteLength,
      encoding: 'utf8' as const,
    })),
  }
  const { uploadId } = await client.beginXfer({
    code: input.code,
    claimToken: input.claimToken,
    kind: input.kind,
    direction: 'to-pc',
    name: input.app.name,
    appId: input.app.id,
    files: manifest.files,
  })
  let done = 0
  const total = Math.max(1, rows.length)
  for (const row of rows) {
    await client.putXferText({
      code: input.code,
      claimToken: input.claimToken,
      uploadId,
      path: row.path,
      text: row.text,
    })
    done += 1
    input.onProgress?.({
      sentChunks: done,
      totalChunks: total,
      ratio: done / total,
    })
  }
  await client.commitXfer({
    code: input.code,
    claimToken: input.claimToken,
    uploadId,
  })
}

export async function publishFileXfer(
  client: DisplayClient,
  input: {
    code: string
    claimToken: string
    fileName: string
    bytes: Uint8Array
    onProgress?: (progress: DisplayUploadProgress) => void
  },
): Promise<void> {
  const path = input.fileName.replace(/\\/g, '/').split('/').pop() || 'file'
  const text = bytesToBase64(input.bytes)
  const { uploadId } = await client.beginXfer({
    code: input.code,
    claimToken: input.claimToken,
    kind: 'file',
    direction: 'to-pc',
    name: path,
    files: [{ path, bytes: input.bytes.byteLength, encoding: 'base64' }],
  })
  await client.putXferText({
    code: input.code,
    claimToken: input.claimToken,
    uploadId,
    path,
    text,
    onProgress: input.onProgress,
  })
  await client.commitXfer({
    code: input.code,
    claimToken: input.claimToken,
    uploadId,
  })
}

export async function pullIncomingXfer(
  client: DisplayClient,
  input: {
    code: string
    claimToken: string
    onProgress?: (progress: DisplayUploadProgress) => void
  },
): Promise<
  | { kind: 'file'; fileName: string; bytes: Uint8Array; uploadId: string }
  | null
> {
  const offer = await peekIncomingXfer(client, input)
  if (!offer) return null
  if (offer.kind !== 'file') {
    await client.ackXfer({
      code: input.code,
      uploadId: offer.uploadId,
      claimToken: input.claimToken,
    })
    return null
  }
  const files: Record<string, string> = {}
  const total = Math.max(1, offer.files.length)
  input.onProgress?.({ sentChunks: 0, totalChunks: total, ratio: 0 })
  let done = 0
  for (const meta of offer.files) {
    const raw = await client.getXferFile({
      code: input.code,
      uploadId: offer.uploadId,
      path: meta.path,
      ticket: offer.ticket,
      claimToken: input.claimToken,
    })
    files[meta.path] = raw
    done += 1
    input.onProgress?.({
      sentChunks: done,
      totalChunks: total,
      ratio: done / total,
    })
  }
  const meta = offer.files[0]
  const path = meta?.path || offer.name || 'file'
  return {
    kind: 'file',
    fileName: path.split('/').pop() || 'file',
    bytes: decodeXferBytes(files[path] || files[Object.keys(files)[0]] || '', meta?.encoding),
    uploadId: offer.uploadId,
  }
}

export async function peekIncomingXfer(
  client: DisplayClient,
  input: { code: string; claimToken: string },
): Promise<XferOffer | null> {
  const { offer } = await peekIncomingXferState(client, input)
  return offer
}

export async function peekIncomingXferState(
  client: DisplayClient,
  input: { code: string; claimToken: string },
): Promise<{ offer: XferOffer | null; watch: XferWatch | null }> {
  const state = await client.getState(input.code)
  const offer = asXferOffer(state.xfer)
  const watch = asXferProgress(state.xfer)
  return {
    offer:
      offer && offer.direction === 'to-phone' && offer.uploadId ? offer : null,
    watch: watch && watch.direction === 'to-phone' ? watch : null,
  }
}
