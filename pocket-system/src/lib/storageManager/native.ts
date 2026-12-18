import { isNativeLlmEnginePackId } from '../llm/ondevice/nativeEngines.ts'
import { invokeNativeHostRpc, hasNativeHostRpc } from '../nativeHostBridge.ts'
import { isStorageItemKind } from './ids.ts'
import type { NativeDiskItem } from './types.ts'

export function canUseOnDeviceStorageBridge(): boolean {
  return hasNativeHostRpc('onDeviceStorageRpc')
}

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    items?: unknown
  }
}

function parseEnvelope(raw: string | null): RpcEnvelope {
  if (raw == null) {
    return { ok: false, status: 501, body: { error: 'onDeviceStorageRpc unavailable' } }
  }
  try {
    const parsed = JSON.parse(raw) as RpcEnvelope
    if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
      return { ok: false, status: 500, body: { error: 'invalid envelope' } }
    }
    if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
    return parsed
  } catch {
    return { ok: false, status: 500, body: { error: 'bridge call failed' } }
  }
}

export class OnDeviceStorageError extends Error {
  readonly code: string
  constructor(message: string, code = 'ondevice_storage') {
    super(message)
    this.name = 'OnDeviceStorageError'
    this.code = code
  }
}

function parseNativeItems(raw: unknown): NativeDiskItem[] {
  if (!Array.isArray(raw)) return []
  const out: NativeDiskItem[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const rawKind = typeof rec.kind === 'string' ? rec.kind : ''
    const id = typeof rec.id === 'string' ? rec.id.trim() : ''
    const bytes = typeof rec.bytes === 'number' ? rec.bytes : Number(rec.bytes)
    // Android names contributed engines individually. Only normalize registered packs.
    const kind = !isStorageItemKind(rawKind) && rawKind.endsWith('-engine') && isNativeLlmEnginePackId(id)
      ? 'llm-engine'
      : rawKind
    if (!isStorageItemKind(kind) || kind.startsWith('ram-')) continue
    if (!id || !Number.isFinite(bytes) || bytes <= 0) continue
    out.push({ kind, id, bytes })
  }
  return out
}

/** Missing bridge → empty list. Bridge present but error → throw. */
export function readNativeDiskInventory(): NativeDiskItem[] {
  if (!canUseOnDeviceStorageBridge()) return []
  const raw = invokeNativeHostRpc('onDeviceStorageRpc', 'inventory', '{}')
  const env = parseEnvelope(raw)
  if (!env.ok) {
    throw new OnDeviceStorageError(
      typeof env.body.error === 'string' && env.body.error
        ? env.body.error
        : 'storage inventory failed',
      'ondevice_storage',
    )
  }
  return parseNativeItems(env.body.items)
}
