import { isBridgeSource } from '../bridgeChannel.ts'
/**
 * Host side of pocket.keepAlive for light apps.
 * One native FGS / short-lived iOS lease per appId.
 */
import {
  acquireTaskKeepAlive,
  ensureTaskKeepAliveNotificationPermission,
  isTaskKeepAliveBridgeAvailable,
  lastTaskKeepAliveSkipReason,
  queryTaskKeepAliveNativeInfo,
  releaseTaskKeepAlive,
  updateTaskKeepAlive,
  type TaskKeepAliveHandle,
  type TaskKeepAliveMeta,
} from '../taskKeepAlive.ts'

const TITLE_MAX = 40
const TEXT_MAX = 80

const leases = new Map<string, TaskKeepAliveHandle>()

export type KeepAliveBridgeRequest = {
  source: 'sepzap-keepalive'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

export function isKeepAliveBridgeRequest(
  data: unknown,
): data is KeepAliveBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as KeepAliveBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-keepalive') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

function clip(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, max)
}

function metaFromParams(
  appId: string,
  params: Record<string, unknown> | undefined,
): TaskKeepAliveMeta {
  const title = clip(params?.title, TITLE_MAX)
  const text = clip(params?.text, TEXT_MAX)
  return {
    appId,
    ...(title ? { title } : {}),
    ...(text ? { text } : {}),
  }
}

export function getLightAppKeepAliveCapabilities(): {
  available: boolean
  persistent: boolean
  shortLived: boolean
  reason?: string
} {
  if (!isTaskKeepAliveBridgeAvailable()) {
    return {
      available: false,
      persistent: false,
      shortLived: false,
      reason: 'unsupported',
    }
  }
  const info = queryTaskKeepAliveNativeInfo()
  return {
    available: true,
    persistent: info.persistent,
    shortLived: info.shortLived,
  }
}

async function startLightAppKeepAlive(
  appId: string,
  params: Record<string, unknown> | undefined,
): Promise<{ token: string }> {
  const meta = metaFromParams(appId, params)
  const existing = leases.get(appId)
  if (existing && !existing.released && existing.token) {
    const stillLive = queryTaskKeepAliveNativeInfo().count > 0
    if (stillLive) {
      updateTaskKeepAlive(existing, meta)
      return { token: existing.token }
    }
  }
  if (existing) {
    releaseTaskKeepAlive(existing)
    leases.delete(appId)
  }
  if (!isTaskKeepAliveBridgeAvailable()) {
    throw new Error('当前环境不能在切走后继续运行')
  }
  await ensureTaskKeepAliveNotificationPermission()
  const handle = acquireTaskKeepAlive('light-app', meta, { debounceMs: 0 })
  if (!handle.token) {
    const detail = lastTaskKeepAliveSkipReason()
    throw new Error(
      detail && detail !== 'no-bridge' && !detail.startsWith('start-failed')
        ? detail
        : '无法继续在后台运行',
    )
  }
  leases.set(appId, handle)
  return { token: handle.token }
}

function updateLightAppKeepAlive(
  appId: string,
  params: Record<string, unknown> | undefined,
): { token: string } {
  const existing = leases.get(appId)
  if (!existing || existing.released || !existing.token) {
    throw new Error('没有进行中的保活')
  }
  updateTaskKeepAlive(existing, metaFromParams(appId, params))
  return { token: existing.token }
}

export function releaseLightAppKeepAlive(appId: string): { stopped: boolean } {
  const existing = leases.get(appId)
  if (!existing) return { stopped: false }
  releaseTaskKeepAlive(existing)
  leases.delete(appId)
  return { stopped: true }
}

export async function handleKeepAliveBridgeRequest(
  appId: string,
  req: KeepAliveBridgeRequest,
): Promise<unknown> {
  const id = appId.trim()
  if (!id) throw new Error('缺少应用')
  switch (req.method) {
    case 'getCapabilities':
      return getLightAppKeepAliveCapabilities()
    case 'start':
      return startLightAppKeepAlive(id, req.params)
    case 'update':
      return updateLightAppKeepAlive(id, req.params)
    case 'stop':
      return releaseLightAppKeepAlive(id)
    default:
      throw new Error(`未知保活方法：${req.method}`)
  }
}

/** Test-only: drop in-memory leases without touching native. */
export function resetLightAppKeepAliveForTests(): void {
  for (const handle of leases.values()) {
    releaseTaskKeepAlive(handle)
  }
  leases.clear()
}
