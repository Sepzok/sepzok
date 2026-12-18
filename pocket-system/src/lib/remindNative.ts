import { t } from './i18n/runtime.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

export function hasNativeRemindBridge(): boolean {
  return hasNativeHostRpc('remindRpc')
}

function nativeRemindRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('remindRpc', method, JSON.stringify(body))
  if (raw == null) {
    throw new Error(t('errors.remind.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.remind.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.remind.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function throwIfFailed(env: RpcEnvelope): Record<string, unknown> {
  if (!env.ok) {
    throw new Error(
      env.body.error || t('errors.remind.failedHttp', { status: env.status }),
    )
  }
  return env.body
}

export function nativeRemindPresent(input: {
  id?: string
  appId?: string
  title: string
  body?: string
  tag?: string
  vibrate?: boolean
  mode?: 'brief' | 'persist'
  autoCloseMs?: number
}): void {
  throwIfFailed(nativeRemindRpc('present', input))
}

export interface NativeRemindSummary {
  id: string
  fireAt: number
  title: string
  body: string
  tag: string
  mode: 'brief' | 'persist'
}

export interface NativeRemindCapabilities {
  present: boolean
  scheduleNative: boolean
  canScheduleExact: boolean
  notificationsEnabled: boolean
  needsSettings?: string[]
}

function asRemindSummary(raw: unknown): NativeRemindSummary {
  if (!raw || typeof raw !== 'object') {
    throw new Error(t('errors.remind.summaryInvalid'))
  }
  const o = raw as Record<string, unknown>
  const id = typeof o.id === 'string' ? o.id : ''
  const fireAt = typeof o.fireAt === 'number' ? o.fireAt : Number(o.fireAt)
  const title = typeof o.title === 'string' ? o.title : ''
  if (!id || !Number.isFinite(fireAt) || !title) {
    throw new Error(t('errors.remind.summaryIncomplete'))
  }
  const mode = o.mode === 'persist' ? 'persist' : 'brief'
  return {
    id,
    fireAt: Math.floor(fireAt),
    title,
    body: typeof o.body === 'string' ? o.body : '',
    tag: typeof o.tag === 'string' ? o.tag : `pocket-remind-${id}`,
    mode,
  }
}

function parseNeedsSettings(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const items = raw.filter((x): x is string => typeof x === 'string')
  return items.length > 0 ? items : undefined
}

export function nativeRemindSchedule(input: {
  id: string
  appId: string
  fireAt: number
  title: string
  body: string
  tag: string
  vibrate: boolean
  mode: 'brief' | 'persist'
  autoCloseMs?: number
}): NativeRemindSummary {
  const body = throwIfFailed(nativeRemindRpc('schedule', input))
  return asRemindSummary(body)
}

export function nativeRemindCancel(appId: string, id: string): boolean {
  const body = throwIfFailed(nativeRemindRpc('cancel', { appId, id }))
  return body.cancelled === true
}

export function nativeRemindCancelAll(appId: string): number {
  const body = throwIfFailed(nativeRemindRpc('cancelAll', { appId }))
  const n = Number(body.count)
  return Number.isFinite(n) ? n : 0
}

export function nativeRemindClearStore(): number {
  const body = throwIfFailed(nativeRemindRpc('clearStore'))
  const n = Number(body.count)
  return Number.isFinite(n) ? n : 0
}

export function nativeRemindList(appId: string): NativeRemindSummary[] {
  const body = throwIfFailed(nativeRemindRpc('list', { appId }))
  const rows = Array.isArray(body.reminders) ? body.reminders : []
  return rows.map(asRemindSummary)
}

export function nativeRemindGetCapabilities(): NativeRemindCapabilities {
  const body = throwIfFailed(nativeRemindRpc('available'))
  return {
    present: body.present !== false,
    scheduleNative: body.scheduleNative === true,
    canScheduleExact: body.canScheduleExact === true,
    notificationsEnabled: body.notificationsEnabled === true,
    needsSettings: parseNeedsSettings(body.needsSettings),
  }
}

export function nativeRemindTriggerPermissionRequest(): void {
  throwIfFailed(nativeRemindRpc('requestPermission'))
}
