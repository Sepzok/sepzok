/**
 * Light-app save to this phone: sepzok.files.save.
 * Host picks Pictures / Movies / Downloads from MIME. Apps do not pass dest.
 */
import { base64ToBytes, bytesToBase64 } from './bytes.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'

export const USER_FILE_CHUNK_BYTES = 256 * 1024
export const USER_FILE_MAX_BYTES = 64 * 1024 * 1024
export const USER_FILE_FOLDER = '随造'

export type UserFileWhere = 'pictures' | 'movies' | 'downloads' | 'browser'

export type UserFileSaveResult = {
  ok: true
  name: string
  where: UserFileWhere
}

type WebSession = {
  id: string
  name: string
  mime: string
  chunks: Uint8Array[]
  bytes: number
}

const webSessions = new Map<string, WebSession>()

export function destForMime(mimeType: string): Exclude<UserFileWhere, 'browser'> {
  const mime = String(mimeType || '')
    .trim()
    .toLowerCase()
  if (mime.startsWith('image/')) return 'pictures'
  if (mime.startsWith('video/')) return 'movies'
  return 'downloads'
}

export function sanitizeUserFileName(raw: string): string {
  const base = String(raw || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\.\./g, '_')
  return base.slice(0, 120) || 'file'
}

export function assertNoSaveDestFields(raw: unknown): void {
  if (!raw || typeof raw !== 'object') return
  const o = raw as Record<string, unknown>
  if ('dest' in o || 'where' in o || 'folder' in o) {
    throw new Error('保存位置由宿主按类型决定')
  }
}

export function decodeDataUrlBytes(dataUrl: string): {
  mime: string
  bytes: Uint8Array
} {
  const value = String(dataUrl || '').trim()
  const m = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/i.exec(value)
  if (!m) {
    throw new Error('file.dataUrl 格式无效，需要 data:*;base64,...')
  }
  if (!m[2]) {
    throw new Error('file.dataUrl 须为 base64 编码')
  }
  const mime = (m[1] || 'application/octet-stream').trim().toLowerCase()
  const bytes = base64ToUint8Array(m[3] || '')
  if (!bytes.byteLength) throw new Error('文件内容为空')
  if (bytes.byteLength > USER_FILE_MAX_BYTES) throw new Error('文件太大')
  return { mime, bytes }
}

export function hasNativeUserFileSave(): boolean {
  return hasNativeHostRpc('saveUserFileRpc')
}

export function callUserFileRpc(
  method: string,
  body: Record<string, unknown>,
): Record<string, unknown> {
  const raw = invokeNativeHostRpc(
    'saveUserFileRpc',
    method,
    JSON.stringify(body),
  )
  if (raw == null) throw new Error('当前环境不能保存到这台设备')
  let parsed: {
    ok?: unknown
    error?: unknown
    body?: { error?: unknown } & Record<string, unknown>
  }
  try {
    parsed = JSON.parse(raw || '{}') as typeof parsed
  } catch {
    throw new Error('保存返回无效 JSON')
  }
  if (parsed.ok === false) {
    const message =
      (typeof parsed.body?.error === 'string' && parsed.body.error) ||
      (typeof parsed.error === 'string' && parsed.error) ||
      '存不到这台手机'
    throw new Error(message)
  }
  return parsed.body && typeof parsed.body === 'object' ? parsed.body : parsed
}

export function handleUserFileMethod(
  method: string,
  params: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const body = params && typeof params === 'object' ? params : {}
  assertNoSaveDestFields(body)
  switch (method) {
    case 'available':
      return {
        save: true,
        maxBytes: USER_FILE_MAX_BYTES,
        chunkBytes: USER_FILE_CHUNK_BYTES,
      }
    case 'begin':
      return beginUserFile(body)
    case 'append':
      return appendUserFile(body)
    case 'finish':
      return finishUserFile(body)
    case 'cancel':
      return cancelUserFile(body)
    default:
      throw new Error(`未知保存方法：${method}`)
  }
}

function beginUserFile(body: Record<string, unknown>): Record<string, unknown> {
  const name = sanitizeUserFileName(
    typeof body.name === 'string' ? body.name : '',
  )
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.trim()
      ? body.mimeType.trim().toLowerCase()
      : 'application/octet-stream'
  if (hasNativeUserFileSave()) {
    return callUserFileRpc('begin', { name, mimeType })
  }
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `web-${Date.now()}-${Math.random().toString(16).slice(2)}`
  webSessions.set(id, { id, name, mime: mimeType, chunks: [], bytes: 0 })
  return { id }
}

function appendUserFile(body: Record<string, unknown>): Record<string, unknown> {
  const id = typeof body.id === 'string' ? body.id.trim() : ''
  const b64 = typeof body.base64 === 'string' ? body.base64 : ''
  if (!id) throw new Error('缺少保存会话')
  if (!b64) throw new Error('缺少文件内容')
  const bytes = base64ToUint8Array(b64)
  if (!bytes.byteLength) throw new Error('文件内容为空')
  if (bytes.byteLength > USER_FILE_CHUNK_BYTES) {
    throw new Error('这一段太大')
  }
  if (hasNativeUserFileSave()) {
    return callUserFileRpc('append', { id, base64: b64 })
  }
  const current = webSessions.get(id)
  if (!current) throw new Error('保存会话已结束')
  if (current.bytes + bytes.byteLength > USER_FILE_MAX_BYTES) {
    webSessions.delete(id)
    throw new Error('文件太大')
  }
  current.chunks.push(bytes)
  current.bytes += bytes.byteLength
  return { ok: true, bytes: current.bytes }
}

function finishUserFile(body: Record<string, unknown>): Record<string, unknown> {
  const id = typeof body.id === 'string' ? body.id.trim() : ''
  if (!id) throw new Error('缺少保存会话')
  if (hasNativeUserFileSave()) {
    const done = callUserFileRpc('finish', { id })
    const name =
      typeof done.name === 'string' && done.name.trim() ? done.name.trim() : 'file'
    const where = normalizeWhere(done.where)
    return { ok: true, name, where }
  }
  const current = webSessions.get(id)
  if (!current) throw new Error('保存会话已结束')
  webSessions.delete(id)
  const bytes = concatChunks(current.chunks, current.bytes)
  downloadBytes(bytes, current.name, current.mime)
  return { ok: true, name: current.name, where: 'browser' }
}

function cancelUserFile(body: Record<string, unknown>): Record<string, unknown> {
  const id = typeof body.id === 'string' ? body.id.trim() : ''
  if (hasNativeUserFileSave()) {
    return callUserFileRpc('cancel', id ? { id } : {})
  }
  if (!id) {
    webSessions.clear()
  } else {
    webSessions.delete(id)
  }
  return { ok: true }
}

function normalizeWhere(raw: unknown): UserFileWhere {
  if (raw === 'pictures' || raw === 'movies' || raw === 'downloads') return raw
  return 'downloads'
}

function concatChunks(chunks: Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

function downloadBytes(bytes: Uint8Array, name: string, mime: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('当前环境不能保存到这台设备')
  }
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy], { type: mime || 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export { bytesToBase64 }

function base64ToUint8Array(b64: string): Uint8Array {
  return base64ToBytes(b64)
}
