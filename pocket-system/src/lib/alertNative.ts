import { isAndroidShell, isIosShell } from './a2hs'
import {
  callPluginByRole,
  requireHostBridgeToken as requireNativeHostToken,
} from './nativeHostBridge.ts'
import { t } from './i18n/runtime.ts'

export interface NativeAlertSummary {
  id: string
  fireAt: number
  title: string
  body: string
  tag: string
}

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string; code?: string }
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new Error(t('errors.alerts.missingHostBridgeToken')),
  )
}

export function hasNativeAlertBridge(): boolean {
  if (typeof window === 'undefined') return false
  if (isAndroidShell() && typeof window.SepzokAndroid?.pluginCall === 'function') {
    return true
  }
  if (isIosShell() && typeof window.SepzokIos?.alertRpc === 'function') {
    return true
  }
  return false
}

function nativeAlertRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  // Member call. Extracting pluginCall breaks the Android WebView bridge.
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  let raw: string
  if (android && typeof android.pluginCall === 'function') {
    requireHostBridgeToken()
    raw = callPluginByRole('full-screen-alert', method, JSON.stringify(body))
  } else if (ios && typeof ios.alertRpc === 'function') {
    raw = ios.alertRpc(requireHostBridgeToken(), method, JSON.stringify(body))
  } else {
    throw new Error(t('errors.alerts.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.alerts.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.alerts.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function throwIfFailed(env: RpcEnvelope): Record<string, unknown> {
  if (!env.ok) {
    throw new Error(
      env.body.error || t('errors.alerts.failedHttp', { status: env.status }),
    )
  }
  return env.body
}

function asSummary(raw: unknown): NativeAlertSummary {
  if (!raw || typeof raw !== 'object') {
    throw new Error(t('errors.alerts.summaryInvalid'))
  }
  const o = raw as Record<string, unknown>
  const id = typeof o.id === 'string' ? o.id : ''
  const fireAt = typeof o.fireAt === 'number' ? o.fireAt : Number(o.fireAt)
  const title = typeof o.title === 'string' ? o.title : ''
  if (!id || !Number.isFinite(fireAt) || !title) {
    throw new Error(t('errors.alerts.summaryIncomplete'))
  }
  return {
    id,
    fireAt: Math.floor(fireAt),
    title,
    body: typeof o.body === 'string' ? o.body : '',
    tag: typeof o.tag === 'string' ? o.tag : `pocket-alert-${id}`,
  }
}

export async function nativeAlertSchedule(input: {
  id: string
  appId: string
  fireAt: number
  title: string
  body: string
  tag: string
  vibrate: boolean
  sound: boolean
}): Promise<NativeAlertSummary> {
  const body = throwIfFailed(nativeAlertRpc('schedule', input))
  return asSummary(body.alert ?? body)
}

export async function nativeAlertCancel(
  appId: string,
  id: string,
): Promise<boolean> {
  const body = throwIfFailed(nativeAlertRpc('cancel', { appId, id }))
  return body.cancelled === true
}

export async function nativeAlertCancelAll(appId: string): Promise<number> {
  const body = throwIfFailed(nativeAlertRpc('cancelAll', { appId }))
  const n = Number(body.count)
  return Number.isFinite(n) ? n : 0
}

export async function nativeAlertClearStore(): Promise<number> {
  const body = throwIfFailed(nativeAlertRpc('clearStore'))
  const n = Number(body.count)
  return Number.isFinite(n) ? n : 0
}

export async function nativeAlertList(
  appId: string,
): Promise<NativeAlertSummary[]> {
  const body = throwIfFailed(nativeAlertRpc('list', { appId }))
  const rows = Array.isArray(body.alerts) ? body.alerts : []
  return rows.map(asSummary)
}

export interface NativeAlertCapabilities {
  present: boolean
  scheduleNative: boolean
  canScheduleExact: boolean
  notificationsEnabled: boolean
  canUseFullScreenIntent: boolean
  backgroundReliable: boolean
  needsSettings?: string[]
}

export interface NativeAlertPermissionResult {
  notifications: 'granted' | 'denied' | 'default'
  canScheduleExact: boolean
  canUseFullScreenIntent: boolean
  needsSettings?: string[]
}

function parseNeedsSettings(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const items = raw.filter((x): x is string => typeof x === 'string')
  return items.length > 0 ? items : undefined
}

function parseCapabilities(body: Record<string, unknown>): NativeAlertCapabilities {
  return {
    present: body.present !== false,
    scheduleNative: body.scheduleNative === true,
    canScheduleExact: body.canScheduleExact === true,
    notificationsEnabled: body.notificationsEnabled === true,
    canUseFullScreenIntent: body.canUseFullScreenIntent === true,
    backgroundReliable: body.backgroundReliable === true,
    needsSettings: parseNeedsSettings(body.needsSettings),
  }
}

export function nativeAlertGetCapabilities(): NativeAlertCapabilities {
  const body = throwIfFailed(nativeAlertRpc('available'))
  return parseCapabilities(body)
}

export function nativeAlertTriggerPermissionRequest(): void {
  throwIfFailed(nativeAlertRpc('requestPermission'))
}
