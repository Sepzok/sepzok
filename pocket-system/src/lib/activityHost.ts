import { isBridgeSource } from './bridgeChannel.ts'
import { t } from './i18n/runtime.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'
import {
  getHostPermissionStatus,
  requestHostPermission,
  type HostPermissionStatus,
} from './hostPermissions.ts'

export type ActivityStepsRange = 'today' | 'session' | 'boot'

export interface ActivityCapabilities {
  steps: boolean
  permission: HostPermissionStatus
}

export interface ActivityStepsResult {
  ok: boolean
  reason?: string
  steps?: number
  range?: ActivityStepsRange
  since?: string
  until?: string
  source?: 'pedometer'
  completeDay?: boolean
  permission?: HostPermissionStatus
}

export type ActivityBridgeMethod = 'getCapabilities' | 'requestPermission' | 'getSteps'

export interface ActivityBridgeRequest {
  source: 'sepzok-activity'
  type: 'request'
  id: number
  method: ActivityBridgeMethod
  params?: Record<string, unknown>
}

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

export function hasNativeActivityBridge(): boolean {
  return hasNativeHostRpc('activityRpc')
}

function nativeActivityRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('activityRpc', method, JSON.stringify(body))
  if (raw == null) {
    throw new Error(t('errors.device.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.device.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.device.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function unsupportedReason(): ActivityStepsResult {
  return { ok: false, reason: 'unsupported' }
}

export function getActivityCapabilities(): ActivityCapabilities {
  if (!hasNativeActivityBridge()) {
    return { steps: false, permission: 'unsupported' }
  }
  const env = nativeActivityRpc('available')
  if (!env.ok) {
    return { steps: false, permission: getHostPermissionStatus('activity') }
  }
  return {
    steps: env.body.steps === true,
    permission: getHostPermissionStatus('activity'),
  }
}

export async function requestActivityPermission(): Promise<HostPermissionStatus> {
  if (!hasNativeActivityBridge()) return 'unsupported'
  return requestHostPermission('activity')
}

function parseRange(raw: unknown): ActivityStepsRange {
  if (raw === 'session' || raw === 'boot' || raw === 'today') return raw
  return 'today'
}

function isoFromMs(raw: unknown): string | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return undefined
  return new Date(raw).toISOString()
}

export async function getActivitySteps(
  rangeRaw: unknown,
): Promise<ActivityStepsResult> {
  if (!hasNativeActivityBridge()) return unsupportedReason()
  const range = parseRange(rangeRaw)
  let permission = getHostPermissionStatus('activity')
  if (permission === 'prompt') {
    permission = await requestHostPermission('activity')
  }
  if (permission !== 'granted') {
    return { ok: false, reason: 'permission', permission }
  }
  const env = nativeActivityRpc('getSteps', { range })
  if (!env.ok) {
    return {
      ok: false,
      reason: env.body.error || t('errors.device.failedHttp', { status: env.status }),
      permission,
    }
  }
  if (env.body.ok === false) {
    return {
      ok: false,
      reason: typeof env.body.reason === 'string' ? env.body.reason : 'unsupported',
      permission,
    }
  }
  if (typeof env.body.steps !== 'number' || !Number.isFinite(env.body.steps)) {
    return { ok: false, reason: 'unsupported', permission }
  }
  const steps = Math.max(0, Math.floor(env.body.steps))
  return {
    ok: true,
    steps,
    range,
    ...(isoFromMs(env.body.sinceMs) ? { since: isoFromMs(env.body.sinceMs) } : {}),
    ...(isoFromMs(env.body.untilMs) ? { until: isoFromMs(env.body.untilMs) } : {}),
    source: env.body.source === 'pedometer' ? 'pedometer' : undefined,
    ...(env.body.completeDay === true ? { completeDay: true } : { completeDay: false }),
    permission,
  }
}

export function isActivityBridgeRequest(data: unknown): data is ActivityBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as ActivityBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzok-activity') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleActivityBridgeRequest(
  req: ActivityBridgeRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'getCapabilities':
      return getActivityCapabilities()
    case 'requestPermission':
      return requestActivityPermission()
    case 'getSteps':
      return getActivitySteps(req.params?.range)
    default:
      return { ok: false, reason: `unknown:${String((req as ActivityBridgeRequest).method)}` }
  }
}
