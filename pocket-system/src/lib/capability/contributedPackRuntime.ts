/**
 * Native and desktop calls for pack rows contributed by engine plugins.
 * The channel name, desktop path, and result parser come from the row.
 */
import { onDeviceLocalToolsEnabled } from '../distribution/mode.ts'
import { hasNativeHostRpc, invokeNativeHostRpc, type NativeHostRpcName } from '../nativeHostBridge.ts'
import { addHostCustomEventListener } from '../bridgeChannel.ts'
import { desktopEngineRpc, isDesktopOnDeviceReady } from '../ondevice/desktopHost.ts'
import { t } from '../i18n/runtime.ts'
import { parseOnDeviceBridgeError } from '../ondevice/testError.ts'
import {
  contributedPackById,
  contributedPackRows,
  loadContributedPrefs,
  markContributedPackInstalled,
  type ContributedPack,
} from '../ondevice/contributedPacks.ts'

type RpcEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown>
}

export class ContributedPackError extends Error {
  readonly code: string
  readonly detail?: string
  constructor(message: string, code: string, detail?: string) {
    super(message)
    this.name = 'ContributedPackError'
    this.code = code
    if (detail) this.detail = detail
  }
}

function canUse(pack: ContributedPack): boolean {
  return (
    onDeviceLocalToolsEnabled() &&
    (hasNativeHostRpc(pack.nativeChannel as NativeHostRpcName) || isDesktopOnDeviceReady())
  )
}

function callRpc(
  pack: ContributedPack,
  method: string,
  body: Record<string, unknown>,
): RpcEnvelope {
  if (hasNativeHostRpc(pack.nativeChannel as NativeHostRpcName)) {
    const raw = invokeNativeHostRpc(
      pack.nativeChannel as NativeHostRpcName,
      method,
      JSON.stringify(body),
    )
    if (raw == null) {
      return { ok: false, status: 501, body: { error: 'host rpc unavailable', code: 'need_installed' } }
    }
    try {
      const parsed = JSON.parse(raw) as RpcEnvelope
      if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
        return { ok: false, status: 500, body: { error: 'invalid envelope', code: pack.errorCode } }
      }
      if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
      return parsed
    } catch {
      return { ok: false, status: 500, body: { error: 'bridge call failed', code: pack.errorCode } }
    }
  }
  if (isDesktopOnDeviceReady()) {
    return desktopEngineRpc(pack.desktopPath, method, body)
  }
  return { ok: false, status: 501, body: { error: 'host rpc unavailable', code: 'need_installed' } }
}

function throwFrom(env: RpcEnvelope, pack: ContributedPack): never {
  const parsed = parseOnDeviceBridgeError(
    env.body,
    t('settings.ondevice.downloadFailed'),
    pack.errorCode,
  )
  throw new ContributedPackError(parsed.message, parsed.code, parsed.detail)
}

function listNative(pack: ContributedPack): string[] {
  if (!canUse(pack)) return []
  const env = callRpc(pack, 'available', {})
  if (!env.ok || !Array.isArray(env.body.packs)) return []
  const known = new Set(
    contributedPackRows()
      .filter((row) => row.nativeChannel === pack.nativeChannel)
      .map((row) => row.id),
  )
  const ids: string[] = []
  for (const item of env.body.packs) {
    if (typeof item === 'string' && known.has(item.trim())) {
      ids.push(item.trim())
      continue
    }
    if (!item || typeof item !== 'object') continue
    const id = (item as { id?: unknown }).id
    const installed = (item as { installed?: unknown }).installed
    if (typeof id === 'string' && known.has(id.trim()) && installed === true) ids.push(id.trim())
  }
  return ids
}

export function contributedPackInstalled(packId: string): boolean {
  const row = contributedPackById(packId)
  if (!row) return false
  const prefs = loadContributedPrefs(row.storageKey).installedPackIds
  return prefs.includes(packId) || listNative(row).includes(packId)
}

export function syncContributedPacksFromNative(): void {
  const seen = new Set<string>()
  for (const row of contributedPackRows()) {
    if (seen.has(row.nativeChannel)) continue
    seen.add(row.nativeChannel)
    for (const id of listNative(row)) markContributedPackInstalled(id)
  }
}

export function startContributedPackDownload(packId: string): void {
  const pack = contributedPackById(packId)
  if (!pack) {
    throw new ContributedPackError(t('settings.ondevice.downloadFailed'), 'unknown_pack')
  }
  const files = pack.files.map((file) => ({ path: file.path, url: file.url }))
  if (files.length === 0 || files.some((file) => file.url.trim().length === 0)) {
    throw new ContributedPackError(t('settings.ondevice.downloadUnavailable'), 'pack_host_absent')
  }
  const env = callRpc(pack, 'downloadAndReady', { packId, files })
  if (!env.ok) throwFrom(env, pack)
}

export function cancelContributedPackDownload(packId: string): void {
  const pack = contributedPackById(packId)
  if (!pack) {
    throw new ContributedPackError(t('settings.ondevice.downloadFailed'), 'unknown_pack')
  }
  const env = callRpc(pack, 'cancelDownload', { packId })
  if (!env.ok) throwFrom(env, pack)
}

export function removeContributedPack(packId: string): void {
  const pack = contributedPackById(packId)
  if (!pack) {
    throw new ContributedPackError(t('settings.ondevice.downloadFailed'), 'unknown_pack')
  }
  const env = callRpc(pack, 'remove', { packId })
  if (!env.ok) throwFrom(env, pack)
}

export function invokeContributedSystemOne(
  space: string,
  input: { state: unknown; questions: Record<string, unknown>; packId?: string },
): unknown {
  const rows = contributedPackRows().filter((row) => row.space === space)
  const fallback = rows[0]
  if (!fallback) {
    throw new ContributedPackError(t('settings.ondevice.downloadFailed'), 'unknown_pack')
  }
  if (!canUse(fallback)) {
    throw new ContributedPackError(t(fallback.needInstalledKey), 'need_installed')
  }
  const requested = input.packId?.trim()
  const pack = requested ? rows.find((row) => row.id === requested) : fallback
  if (!pack) {
    throw new ContributedPackError(t(fallback.needEngineKey), 'unknown_pack')
  }
  const env = callRpc(pack, 'systemOne', {
    packId: pack.id,
    state: input.state,
    questions: input.questions,
  })
  if (!env.ok) throwFrom(env, pack)
  return pack.readResult(env.body, pack.id)
}

export function subscribeContributedPacks(
  onEvent: (ev: {
    event: string
    packId?: string
    received?: number
    total?: number
    error?: string
    detail?: string
  }) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const names = [...new Set(contributedPackRows().map((row) => row.nativeEvent))]
  const handler = (event: Event) => {
    const detail = (event as CustomEvent).detail
    if (!detail || typeof detail !== 'object') return
    const row = detail as { event?: unknown }
    if (typeof row.event !== 'string') return
    onEvent(detail as { event: string; packId?: string })
  }
  const unsubs = names.map((name) => addHostCustomEventListener(name, handler))
  return () => {
    for (const unsub of unsubs) unsub()
  }
}
