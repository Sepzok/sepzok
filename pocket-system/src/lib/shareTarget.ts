import { isBridgeSource } from './bridgeChannel.ts'

/**
 * Android shell share / VIEW → SPA.
 *
 * Native returns JSON (or legacy plain text). Package/import still wins;
 * otherwise candidates = hostCompose ∪ acceptShare-matching apps.
 */

import { parsePackage } from './exportImport'
import { looksLikeOpenAppPack, parseOpenAppPack } from './openApp/parse.ts'
import { t } from './i18n/runtime.ts'
import { externalFileImportForbiddenMessage, externalFileImportOn } from './fileImport/external.ts'
import { linkInstallForbiddenMessage } from './packageImportPolicy'
import { isSlug } from './packageLinks'
import type { PocketApp } from '../types'

export const SHARE_TOO_LARGE_MARKER = '__sepzok_share_too_large__'
export const SHARE_READ_ERROR_MARKER = '__sepzok_share_read_error__'

export const HOST_COMPOSE_LABEL = t('errors.share.hostComposeLabel')

export interface NativeShareImage {
  mimeType: string
  base64: string
  name?: string
}

/** Structured payload from SepzokAndroid.consumeSharePayload() */
export interface NativeSharePayload {
  mimeType: string
  text?: string
  url?: string
  image?: NativeShareImage
  error?: string
}

/** Delivered to light apps via sepzok.share */
export interface LightAppSharePayload {
  mimeType: string
  text?: string
  url?: string
  image?: { mimeType: string; dataUrl: string }
}

export type ClassifiedShare =
  | { kind: 'package'; raw: string }
  /** @deprecated Link/slug install removed; only emitted as error path historically. */
  | { kind: 'import'; source: string }
  | { kind: 'business'; payload: NativeSharePayload }
  | { kind: 'error'; message: string }

export type ShareCandidate =
  | { kind: 'hostCompose'; label: string }
  | { kind: 'app'; appId: string; name: string; label: string }

// Window.SepzokAndroid is declared in gateway/androidBridge.ts

let pendingBizShare: { appId: string; payload: LightAppSharePayload } | null =
  null

export function readShareQuery(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
): boolean {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`)
  return params.get('share') === '1'
}

export function clearShareQuery(): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (!url.searchParams.has('share')) return
  url.searchParams.delete('share')
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.replaceState({}, '', next)
}

function hostBridgeToken(): string {
  return typeof window !== 'undefined' ? window.__sepzokHostBridgeToken?.trim() || '' : ''
}

/** Read and clear the one-shot payload from the installed-app bridge (empty if none). */
export function consumeNativeSharePayload(): string {
  // Must call as bridge.consumeSharePayload() — extracted fn breaks Android WebView.
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  try {
    let raw = ''
    if (android && typeof android.consumeSharePayload === 'function') {
      raw = android.consumeSharePayload(hostBridgeToken())
    } else if (ios && typeof ios.consumeSharePayload === 'function') {
      raw = ios.consumeSharePayload(hostBridgeToken())
    } else {
      return ''
    }
    return typeof raw === 'string' ? raw : ''
  } catch {
    return ''
  }
}

export function mimeMatches(declared: string[], incoming: string): boolean {
  const target = incoming.trim().toLowerCase()
  if (!target) return false
  for (const raw of declared) {
    const pattern = raw.trim().toLowerCase()
    if (!pattern || pattern === '*/*') continue
    if (pattern.endsWith('/*')) {
      const main = pattern.slice(0, -2)
      if (main && target.startsWith(`${main}/`)) return true
      continue
    }
    if (pattern === target) return true
  }
  return false
}

export function listShareReceivers(
  apps: PocketApp[],
  mimeType: string,
): PocketApp[] {
  return apps.filter(
    (app) =>
      app.role !== 'home' &&
      app.acceptShare?.mimeTypes?.length &&
      mimeMatches(app.acceptShare.mimeTypes, mimeType),
  )
}

/** Host compose is always included. */
export function listShareCandidates(
  apps: PocketApp[],
  mimeType: string,
): ShareCandidate[] {
  const host: ShareCandidate = {
    kind: 'hostCompose',
    label: HOST_COMPOSE_LABEL,
  }
  const receivers = listShareReceivers(apps, mimeType).map(
    (app): ShareCandidate => ({
      kind: 'app',
      appId: app.id,
      name: app.name,
      label: app.name,
    }),
  )
  return [host, ...receivers]
}

export function setPendingShareForApp(
  appId: string,
  payload: LightAppSharePayload,
): void {
  pendingBizShare = { appId, payload }
}

export function peekPendingShareForApp(
  appId: string,
): LightAppSharePayload | null {
  if (!pendingBizShare || pendingBizShare.appId !== appId) return null
  return pendingBizShare.payload
}

export function consumePendingShareForApp(
  appId: string,
): LightAppSharePayload | null {
  if (!pendingBizShare || pendingBizShare.appId !== appId) return null
  const payload = pendingBizShare.payload
  pendingBizShare = null
  return payload
}

export function clearPendingShare(): void {
  pendingBizShare = null
}

export function toLightAppSharePayload(
  payload: NativeSharePayload,
): LightAppSharePayload {
  const out: LightAppSharePayload = {
    mimeType: payload.mimeType || 'application/octet-stream',
  }
  if (payload.text?.trim()) out.text = payload.text.trim()
  if (payload.url?.trim()) out.url = payload.url.trim()
  if (payload.image?.base64) {
    const mime = payload.image.mimeType || 'image/jpeg'
    out.image = {
      mimeType: mime,
      dataUrl: `data:${mime};base64,${payload.image.base64}`,
    }
  }
  return out
}

/**
 * Parse bridge string: structured JSON, error markers, or legacy plain text.
 */
export function parseNativeShareRaw(raw: string): NativeSharePayload | { error: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { error: t('errors.share.empty') }
  }
  if (
    trimmed === SHARE_TOO_LARGE_MARKER ||
    trimmed === '{"error":"too_large"}'
  ) {
    return {
      error: t('errors.share.tooLarge'),
    }
  }
  if (
    trimmed === SHARE_READ_ERROR_MARKER ||
    trimmed === '{"error":"read_error"}'
  ) {
    return {
      error: t('errors.share.readError'),
    }
  }

  if (trimmed.startsWith('{')) {
    try {
      const data = JSON.parse(trimmed) as Record<string, unknown>
      if (typeof data.error === 'string') {
        if (data.error === 'too_large') {
          return {
            error: t('errors.share.tooLarge'),
          }
        }
        if (data.error === 'read_error') {
          return {
            error: t('errors.share.readError'),
          }
        }
        return { error: data.error }
      }
      if (typeof data.mimeType === 'string' || data.text || data.image) {
        return normalizeNativeObject(data)
      }
    } catch {
      // fall through — may be pocket-app JSON
    }
  }

  return {
    mimeType: 'text/plain',
    text: trimmed,
    url: extractHttpUrl(trimmed) ?? undefined,
  }
}

function normalizeNativeObject(data: Record<string, unknown>): NativeSharePayload {
  const text =
    typeof data.text === 'string' && data.text.trim() ? data.text.trim() : undefined
  let url =
    typeof data.url === 'string' && data.url.trim() ? data.url.trim() : undefined
  if (!url && text) url = extractHttpUrl(text) ?? undefined

  let image: NativeShareImage | undefined
  const img = data.image
  if (img && typeof img === 'object') {
    const o = img as Record<string, unknown>
    const base64 = typeof o.base64 === 'string' ? o.base64 : ''
    if (base64) {
      image = {
        mimeType:
          typeof o.mimeType === 'string' && o.mimeType.trim()
            ? o.mimeType.trim()
            : 'image/jpeg',
        base64,
        name: typeof o.name === 'string' ? o.name : undefined,
      }
    }
  }

  let mimeType =
    typeof data.mimeType === 'string' && data.mimeType.trim()
      ? data.mimeType.trim().toLowerCase()
      : image
        ? image.mimeType
        : 'text/plain'

  return { mimeType, text, url, image }
}

export function classifySharePayload(raw: string): ClassifiedShare {
  const parsed = parseNativeShareRaw(raw)
  if (!('mimeType' in parsed)) {
    return { kind: 'error', message: parsed.error }
  }
  const payload = parsed
  if (payload.error) {
    return { kind: 'error', message: payload.error }
  }

  const text = payload.text?.trim() || ''
  if (text.startsWith('{')) {
    try {
      const data = JSON.parse(text) as unknown
      if (looksLikeOpenAppPack(data)) {
        parseOpenAppPack(text)
      } else {
        parsePackage(text)
      }
      if (!externalFileImportOn()) {
        return { kind: 'error', message: externalFileImportForbiddenMessage() }
      }
      return { kind: 'package', raw: text }
    } catch {
      // not an installable light-app package
    }
  }

  // Link / slug / package-URL shares are no longer installable via fetch.
  if (text) {
    const fromUrl = extractImportSourceFromUrl(text)
    if (fromUrl || isSlug(text) || (text.startsWith('/packages/') && text.endsWith('.sepzok.json'))) {
      return { kind: 'error', message: linkInstallForbiddenMessage() }
    }
  }

  if (payload.url) {
    const fromUrl = extractImportSourceFromUrl(payload.url)
    if (fromUrl) {
      return { kind: 'error', message: linkInstallForbiddenMessage() }
    }
  }

  if (!text && !payload.url && !payload.image) {
    return { kind: 'error', message: t('errors.share.empty') }
  }

  return { kind: 'business', payload }
}

/** @deprecated use classifySharePayload */
export function classifySharedText(text: string): ClassifiedShare {
  return classifySharePayload(text)
}

function extractHttpUrl(raw: string): string | null {
  const trimmed = raw.trim()
  try {
    const url = new URL(trimmed)
    if (url.protocol === 'http:' || url.protocol === 'https:') return trimmed
  } catch {
    // not a bare URL
  }
  return null
}

export type ShareBridgeMethod =
  | 'getPending'
  | 'consume'
  | 'send'
  | 'canSend'

export interface ShareBridgeRequest {
  source: 'sepzap-share'
  type: 'request'
  id: number
  method: ShareBridgeMethod
  params?: Record<string, unknown>
}

const SHARE_BRIDGE_METHODS = new Set<string>([
  'getPending',
  'consume',
  'send',
  'canSend',
])

export function isShareBridgeRequest(data: unknown): data is ShareBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as ShareBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-share') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string' &&
    SHARE_BRIDGE_METHODS.has(d.method)
  )
}

export async function handleShareBridgeRequest(
  appId: string,
  req: ShareBridgeRequest,
): Promise<unknown> {
  if (req.method === 'getPending') {
    return peekPendingShareForApp(appId)
  }
  if (req.method === 'consume') {
    return consumePendingShareForApp(appId)
  }
  const { canShareOutbound, shareOutbound } = await import('./shareOutbound')
  if (req.method === 'canSend') {
    return canShareOutbound()
  }
  if (req.method === 'send') {
    return shareOutbound(req.params ?? {})
  }
  throw new Error(t('errors.share.unknownMethod', { method: req.method }))
}

function extractImportSourceFromUrl(raw: string): string | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null
  }

  const importParam = url.searchParams.get('import')?.trim()
  if (importParam) {
    return importParam
  }

  const path = url.pathname
  if (
    path.endsWith('.sepzok.json') ||
    path.endsWith('.sepzok.json') ||
    /\/packages\/[^/]+\.(sepzap|pocket)\.json$/i.test(path)
  ) {
    return raw
  }

  return null
}
