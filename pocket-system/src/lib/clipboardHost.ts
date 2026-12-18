import { isBridgeSource } from './bridgeChannel.ts'
import { requestHostConfirm } from './hostDialog.ts'
import { t } from './i18n/runtime.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'

export interface ClipboardWriteResult {
  ok: true
}

export interface ClipboardReadResult {
  text: string
}

export interface ClipboardAvailableResult {
  write: boolean
  read: boolean
}

export type ClipboardBridgeMethod = 'write' | 'read' | 'available'

export interface ClipboardBridgeRequest {
  source: 'sepzap-clipboard'
  type: 'request'
  id: number
  method: ClipboardBridgeMethod
  params?: Record<string, unknown>
}

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

export function hasNativeClipboardBridge(): boolean {
  return hasNativeHostRpc('clipboardRpc')
}

function nativeClipboardRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('clipboardRpc', method, JSON.stringify(body))
  if (raw == null) {
    throw new Error(t('errors.clipboard.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.clipboard.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.clipboard.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function throwIfFailed(env: RpcEnvelope): void {
  if (!env.ok) {
    throw new Error(
      env.body.error || t('errors.clipboard.failedHttp', { status: env.status }),
    )
  }
}

export async function writeClipboardText(text: string): Promise<ClipboardWriteResult> {
  const value = String(text ?? '')
  if (hasNativeClipboardBridge()) {
    throwIfFailed(nativeClipboardRpc('write', { text: value }))
    return { ok: true }
  }
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.writeText !== 'function'
  ) {
    throw new Error(t('errors.clipboard.unsupported'))
  }
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    throw new Error(t('errors.clipboard.needAllow'))
  }
  return { ok: true }
}

export async function readClipboardText(): Promise<ClipboardReadResult> {
  if (hasNativeClipboardBridge()) {
    const env = nativeClipboardRpc('read')
    throwIfFailed(env)
    return { text: typeof env.body.text === 'string' ? env.body.text : '' }
  }
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.readText !== 'function'
  ) {
    throw new Error(t('errors.clipboard.readUnsupported'))
  }
  try {
    const text = await navigator.clipboard.readText()
    return { text: typeof text === 'string' ? text : '' }
  } catch {
    throw new Error(t('errors.clipboard.needAllow'))
  }
}

export async function clipboardAvailable(): Promise<ClipboardAvailableResult> {
  if (hasNativeClipboardBridge()) {
    const env = nativeClipboardRpc('available')
    throwIfFailed(env)
    return {
      write: env.body.write !== false,
      read: env.body.read !== false,
    }
  }
  const web =
    typeof navigator !== 'undefined' &&
    !!navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  const webRead =
    typeof navigator !== 'undefined' &&
    !!navigator.clipboard &&
    typeof navigator.clipboard.readText === 'function'
  return { write: web, read: webRead }
}

export function isClipboardBridgeRequest(
  data: unknown,
): data is ClipboardBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as ClipboardBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-clipboard') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

let readConfirmOverride: (() => Promise<boolean>) | null = null

/** Tests install a resolver. Production uses the host confirm dialog. */
export function __setClipboardReadConfirmForTests(
  confirm: (() => Promise<boolean>) | null,
): void {
  readConfirmOverride = confirm
}

async function confirmClipboardRead(): Promise<boolean> {
  if (readConfirmOverride) return readConfirmOverride()
  return requestHostConfirm({
    title: t('errors.clipboard.readConfirmTitle'),
    body: t('errors.clipboard.readConfirmBody'),
    confirmLabel: t('chrome.common.confirm'),
    cancelLabel: t('chrome.common.cancel'),
  })
}

export async function handleClipboardBridgeRequest(
  req: ClipboardBridgeRequest,
): Promise<unknown> {
  if (req.method === 'write') {
    const text = typeof req.params?.text === 'string' ? req.params.text : ''
    return writeClipboardText(text)
  }
  if (req.method === 'read') {
    const allowed = await confirmClipboardRead()
    if (!allowed) throw new Error(t('errors.clipboard.readDenied'))
    return readClipboardText()
  }
  if (req.method === 'available') {
    return clipboardAvailable()
  }
  throw new Error(t('errors.clipboard.unknownMethod', { method: req.method }))
}
