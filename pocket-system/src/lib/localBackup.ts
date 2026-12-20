import { isAndroidShell, isIosShell } from './a2hs.ts'
import { peekHostBridgeToken } from './durableStore/nativeRpc.ts'

/** Keep each JS-bridge chunk below the installed-app OOM line. */
export const PUBLIC_FILE_CHUNK_BYTES = 256 * 1024

export type SavedLocalBackup = {
  name: string
  where: 'downloads' | 'browser'
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

function callSavePublic(
  method: string,
  body: Record<string, unknown>,
): Record<string, unknown> {
  const token = peekHostBridgeToken()
  if (!token) throw new Error('missing host bridge token')
  const android = typeof window !== 'undefined' ? window.SepzokAndroid : undefined
  const ios = typeof window !== 'undefined' ? window.SepzokIos : undefined
  let raw: string
  if (android && typeof android.savePublicFileRpc === 'function') {
    raw = android.savePublicFileRpc(token, method, JSON.stringify(body))
  } else if (ios && typeof ios.savePublicFileRpc === 'function') {
    raw = ios.savePublicFileRpc(token, method, JSON.stringify(body))
  } else {
    throw new Error('savePublicFileRpc unavailable')
  }
  let parsed: {
    ok?: unknown
    error?: unknown
    body?: { error?: unknown } & Record<string, unknown>
  }
  try {
    parsed = JSON.parse(raw || '{}') as typeof parsed
  } catch {
    throw new Error('保存位置返回无效 JSON')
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

export function canSavePublicFile(): boolean {
  if (typeof window === 'undefined') return false
  if (!peekHostBridgeToken()) return false
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  return (
    (isAndroidShell() && typeof android?.savePublicFileRpc === 'function') ||
    (isIosShell() && typeof ios?.savePublicFileRpc === 'function')
  )
}

type Produce = (write: (bytes: Uint8Array) => Promise<void>) => Promise<void>

async function saveViaPublicRpc(
  produce: Produce,
  name: string,
  backup: boolean,
): Promise<SavedLocalBackup> {
  const mimeType = name.endsWith('.zip') ? 'application/zip' : 'application/gzip'
  const began = callSavePublic('begin', { name, mimeType, ...(backup ? { backupZip: true } : {}) })
  const id = typeof began.id === 'string' ? began.id : ''
  if (!id) throw new Error('保存会话无效')
  try {
    let sent = 0
    await produce(async body => {
      for (let offset = 0; offset < body.byteLength; offset += PUBLIC_FILE_CHUNK_BYTES) {
        const chunk = body.subarray(offset, offset + PUBLIC_FILE_CHUNK_BYTES)
        callSavePublic('append', { id, base64: bytesToB64(chunk) })
        sent += chunk.length
        if (sent >= PUBLIC_FILE_CHUNK_BYTES * 4) {
          await new Promise<void>(resolve => setTimeout(resolve, 0))
          sent = 0
        }
      }
    })
    const done = callSavePublic('finish', { id })
    const savedName =
      typeof done.name === 'string' && done.name.trim() ? done.name.trim() : name
    return { name: savedName, where: 'downloads' }
  } catch (err) {
    try {
      callSavePublic('cancel', { id })
    } catch {
      /* session already gone */
    }
    throw err
  }
}

/** Save a backup where the user can find it. Installed app: Downloads/Sepzok. */
export async function saveLocalBackupFile(
  body: Uint8Array,
  name: string,
): Promise<SavedLocalBackup> {
  return saveLocalStream(name, write => write(body), false)
}

export async function saveLocalStream(name: string, produce: Produce, backup = true): Promise<SavedLocalBackup> {
  if (canSavePublicFile()) return saveViaPublicRpc(produce, name, backup)
  const parts: Blob[] = []
  await produce(async bytes => { parts.push(new Blob([new Uint8Array(bytes)])) })
  const type = name.endsWith('.zip') ? 'application/zip' : 'application/gzip'
  downloadBlob(new Blob(parts, { type }), name)
  return { name, where: 'browser' }
}

export function backupFileName(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return `sepzok-backup-${stamp}.zip`
}
