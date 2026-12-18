/**
 * Unified outbound share exit: light apps (sepzok.share.send) and host UI.
 * Native shell: SepzokAndroid / SepzokIos.shareOutbound → system chooser.
 * Browser: navigator.share / clipboard / download (honest mode).
 */

import { isAndroidShell, isIosShell } from './a2hs'
import { base64ToBytes, bytesToBase64 } from './bytes.ts'
import { copyToClipboard } from './exportImport'
import { t } from './i18n/runtime.ts'

export const SHARE_OUTBOUND_MAX_BYTES = 4 * 1024 * 1024
/** Installed-app JS bridge OOMs well below 4MB. Keep local share packs small. */
export const SHARE_BRIDGE_SAFE_BYTES = 384 * 1024

export type ShareOutboundMode = 'android' | 'web' | 'clipboard' | 'download'

export interface ShareOutboundFile {
  name: string
  mimeType: string
  dataUrl?: string
  base64?: string
}

export interface ShareOutboundPayload {
  text?: string
  url?: string
  title?: string
  file?: ShareOutboundFile
}

export interface ShareOutboundResult {
  ok: boolean
  mode: ShareOutboundMode
}

export function canShareOutbound(): boolean {
  if (
    typeof window !== 'undefined' &&
    (window.SepzokAndroid?.shareOutbound || window.SepzokIos?.shareOutbound)
  ) {
    return true
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    return true
  }
  // Text can always fall back to clipboard; files to download (non-Android-shell).
  return true
}

export function normalizeShareOutboundPayload(
  raw: unknown,
): ShareOutboundPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error(t('prompts.shareOutbound.invalidParams'))
  }
  const o = raw as Record<string, unknown>
  const text =
    typeof o.text === 'string' && o.text.trim() ? o.text.trim() : undefined
  const url =
    typeof o.url === 'string' && o.url.trim() ? o.url.trim() : undefined
  const title =
    typeof o.title === 'string' && o.title.trim() ? o.title.trim() : undefined

  let file: ShareOutboundFile | undefined
  if (o.file != null) {
    if (typeof o.file !== 'object') {
      throw new Error(t('prompts.shareOutbound.fileMustBeObject'))
    }
    const f = o.file as Record<string, unknown>
    const name = typeof f.name === 'string' ? f.name.trim() : ''
    const mimeType =
      typeof f.mimeType === 'string' ? f.mimeType.trim().toLowerCase() : ''
    const dataUrl =
      typeof f.dataUrl === 'string' && f.dataUrl.trim()
        ? f.dataUrl.trim()
        : undefined
    const base64 =
      typeof f.base64 === 'string' && f.base64.trim()
        ? f.base64.trim()
        : undefined
    if (!name) throw new Error(t('prompts.shareOutbound.fileNameRequired'))
    if (!mimeType) throw new Error(t('prompts.shareOutbound.fileMimeRequired'))
    if (!dataUrl && !base64) {
      throw new Error(t('prompts.shareOutbound.fileDataRequired'))
    }
    if (name.includes('..') || name.includes('/') || name.includes('\\')) {
      throw new Error(t('prompts.shareOutbound.fileNameNoPath'))
    }
    file = { name, mimeType, dataUrl, base64 }
  }

  if (!text && !url && !file) {
    throw new Error(t('prompts.shareOutbound.emptyContent'))
  }

  assertPayloadSize({ text, url, file })
  return { text, url, title, file }
}

function assertPayloadSize(payload: ShareOutboundPayload): void {
  let chars = (payload.text?.length ?? 0) + (payload.url?.length ?? 0)
  if (payload.file) {
    const b64 = payload.file.base64 || extractBase64FromDataUrl(payload.file.dataUrl)
    // rough decoded size ≈ base64 * 3/4
    const decoded = Math.floor((b64?.length ?? 0) * 0.75)
    if (decoded > SHARE_OUTBOUND_MAX_BYTES) {
      throw new Error('分享文件过大（超过约 4MB）')
    }
    chars += b64?.length ?? 0
  }
  if (chars > SHARE_OUTBOUND_MAX_BYTES * 2) {
    throw new Error('分享内容过大（超过约 4MB）')
  }
}

function extractBase64FromDataUrl(dataUrl?: string): string | undefined {
  if (!dataUrl) return undefined
  const i = dataUrl.indexOf('base64,')
  if (i < 0) return undefined
  return dataUrl.slice(i + 'base64,'.length)
}

/** Resolve file to { base64, mimeType, name } for the native bridge. */
export function fileToNativeParts(file: ShareOutboundFile): {
  name: string
  mimeType: string
  base64: string
} {
  if (file.base64) {
    return { name: file.name, mimeType: file.mimeType, base64: file.base64 }
  }
  const dataUrl = file.dataUrl!
  const m = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/i.exec(dataUrl)
  if (!m) {
    throw new Error('file.dataUrl 格式无效，需要 data:*;base64,...')
  }
  const mime = (m[1] || file.mimeType || 'application/octet-stream').toLowerCase()
  const isB64 = Boolean(m[2])
  const data = m[3] || ''
  if (!isB64) {
    throw new Error('file.dataUrl 须为 base64 编码')
  }
  return { name: file.name, mimeType: mime, base64: data }
}

/**
 * Unified outbound share. Prefer installed-app bridge; otherwise Web Share / clipboard / download.
 */
export async function shareOutbound(
  payloadInput: unknown,
): Promise<ShareOutboundResult> {
  const payload = normalizeShareOutboundPayload(payloadInput)
  const androidBridge =
    typeof window !== 'undefined' ? window.SepzokAndroid : undefined
  const iosBridge = typeof window !== 'undefined' ? window.SepzokIos : undefined
  // Must call as bridge.shareOutbound(...) — extracted fn breaks Android WebView.
  const hasNativeShare =
    (androidBridge && typeof androidBridge.shareOutbound === 'function') ||
    (iosBridge && typeof iosBridge.shareOutbound === 'function')

  if (hasNativeShare) {
    const body: Record<string, unknown> = {}
    if (payload.text) body.text = payload.text
    if (payload.url) body.url = payload.url
    if (payload.title) body.title = payload.title
    if (payload.file) {
      const parts = fileToNativeParts(payload.file)
      body.file = parts
    }
    let raw: string
    try {
      const json = JSON.stringify(body)
      const token =
        typeof window !== 'undefined' ? window.__sepzokHostBridgeToken?.trim() || '' : ''
      raw =
        androidBridge && typeof androidBridge.shareOutbound === 'function'
          ? androidBridge.shareOutbound(token, json)
          : iosBridge!.shareOutbound!(token, json)
    } catch (err) {
      throw new Error(
        err instanceof Error ? err.message : '调用系统分享失败',
      )
    }
    let parsed: { ok?: boolean; error?: string; stub?: boolean }
    try {
      parsed = JSON.parse(raw || '{}') as {
        ok?: boolean
        error?: string
        stub?: boolean
      }
    } catch {
      throw new Error('系统分享返回无效 JSON')
    }
    if (!parsed.ok) {
      throw new Error(parsed.error || '系统分享失败')
    }
    if (parsed.stub) {
      throw new Error(
        '当前应用的系统分享仍为 stub；请更新到支持 UIActivityViewController / 系统分享的版本。',
      )
    }
    // 'android' = native system share sheet (Android/iOS app bridge).
    return { ok: true, mode: 'android' }
  }

  if (isAndroidShell() || isIosShell()) {
    // Bundled shell must use the native bridge for a real share sheet.
    throw new Error(
      isIosShell()
        ? '当前 iOS 应用不支持分享到其他应用，请更新后重试。'
        : '当前随造版本不支持分享到其他应用，请更新 APK 后重试。',
    )
  }

  return shareOutboundWeb(payload)
}

async function shareOutboundWeb(
  payload: ShareOutboundPayload,
): Promise<ShareOutboundResult> {
  const title = payload.title || '随造'
  const textParts = [payload.text, payload.url].filter(Boolean) as string[]
  const text = textParts.join('\n')

  if (typeof navigator.share === 'function') {
    try {
      const data: ShareData = { title }
      if (text) data.text = text
      if (payload.url) data.url = payload.url

      if (payload.file && typeof File !== 'undefined') {
        const parts = fileToNativeParts(payload.file)
        const bytes = base64ToUint8Array(parts.base64)
        const file = new File([bytes], parts.name, { type: parts.mimeType })
        const nav = navigator as Navigator & {
          canShare?: (data: ShareData) => boolean
        }
        const withFiles = { ...data, files: [file] }
        if (!nav.canShare || nav.canShare(withFiles)) {
          await navigator.share(withFiles)
          return { ok: true, mode: 'web' }
        }
      }

      if (text || payload.url) {
        await navigator.share(data)
        return { ok: true, mode: 'web' }
      }
    } catch (err) {
      // User cancel is not a hard failure in some browsers
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { ok: true, mode: 'web' }
      }
      // fall through to clipboard/download
    }
  }

  if (payload.file && !text) {
    const parts = fileToNativeParts(payload.file)
    const bytes = base64ToUint8Array(parts.base64)
    const blob = new Blob([bytes], { type: parts.mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = parts.name
    a.click()
    URL.revokeObjectURL(url)
    return { ok: true, mode: 'download' }
  }

  if (payload.file && text) {
    // Cannot attach file via clipboard; download file and copy text.
    const parts = fileToNativeParts(payload.file)
    const bytes = base64ToUint8Array(parts.base64)
    const blob = new Blob([bytes], { type: parts.mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = parts.name
    a.click()
    URL.revokeObjectURL(url)
    await copyToClipboard(text)
    return { ok: true, mode: 'download' }
  }

  if (text) {
    await copyToClipboard(text)
    return { ok: true, mode: 'clipboard' }
  }

  throw new Error('无法分享：当前环境不支持系统分享面板')
}

export { bytesToBase64 }

function base64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  return base64ToBytes(b64) as Uint8Array<ArrayBuffer>
}

/** Host helper: share a UTF-8 text document (e.g. .sepzok.json). */
export async function shareTextFile(options: {
  name: string
  mimeType: string
  text: string
  title?: string
}): Promise<ShareOutboundResult> {
  const bytes = new TextEncoder().encode(options.text)
  const cap =
    isAndroidShell() || isIosShell()
      ? SHARE_BRIDGE_SAFE_BYTES
      : SHARE_OUTBOUND_MAX_BYTES
  if (bytes.length > cap) {
    throw new Error(t('prompts.shareOutbound.bridgeTooLarge'))
  }
  return shareOutbound({
    title: options.title,
    file: {
      name: options.name,
      mimeType: options.mimeType,
      base64: bytesToBase64(bytes),
    },
  })
}

/** Host helper: share a binary file (e.g. .pplay). */
export async function shareBinaryFile(options: {
  name: string
  mimeType: string
  bytes: ArrayBuffer
  title?: string
}): Promise<ShareOutboundResult> {
  const u8 = new Uint8Array(options.bytes)
  const cap =
    isAndroidShell() || isIosShell()
      ? SHARE_BRIDGE_SAFE_BYTES
      : SHARE_OUTBOUND_MAX_BYTES
  if (u8.length > cap) {
    throw new Error(t('prompts.shareOutbound.bridgeTooLarge'))
  }
  return shareOutbound({
    title: options.title,
    file: {
      name: options.name,
      mimeType: options.mimeType,
      base64: bytesToBase64(u8),
    },
  })
}
