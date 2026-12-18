import { addHostCustomEventListener, isBridgeSource } from './bridgeChannel.ts'
import {
  clearAlertsForApp,
  deleteAlert,
  listAllAlerts,
  listAlertsForApp,
  putAlert,
  type StoredAlert,
} from './db'
import { newId } from './id'
import {
  hasNativeAlertBridge,
  nativeAlertCancel,
  nativeAlertCancelAll,
  nativeAlertGetCapabilities,
  nativeAlertList,
  nativeAlertSchedule,
  nativeAlertTriggerPermissionRequest,
  type NativeAlertCapabilities,
  type NativeAlertPermissionResult,
} from './alertNative'
import { isAndroidShell, isIosShell } from './a2hs'
import { t } from './i18n/runtime.ts'

export type AlertAction = 'accept' | 'dismiss' | 'superseded'

export interface ScheduleAlertInput {
  id?: string
  at?: number
  in?: number
  title: string
  body?: string
  tag?: string
  vibrate?: boolean
  sound?: boolean
}

export interface PresentAlertInput {
  title: string
  body?: string
  tag?: string
  vibrate?: boolean
  sound?: boolean
}

export interface ScheduledAlertSummary {
  id: string
  fireAt: number
  title: string
  body: string
  tag: string
}

export type AlertCapabilities = NativeAlertCapabilities

export type AlertPermissionResult = Omit<
  NativeAlertPermissionResult,
  'notifications'
> & {
  notifications: NativeAlertPermissionResult['notifications'] | 'unsupported'
}

const ALERT_PERMISSION_WAIT_MS = 60_000

export interface AlertActionResult {
  id: string
  action: AlertAction
  vibratePlayed: boolean
  soundPlayed: boolean
}

export interface ActiveCallAlert {
  id: string
  appId: string
  title: string
  body: string
  tag: string
  vibrate: boolean
  sound: boolean
}

export type AlertActionListener = (
  detail: AlertActionResult & { appId: string; tag: string },
) => void

const timers = new Map<string, ReturnType<typeof setTimeout>>()
const actionListeners = new Set<AlertActionListener>()

type PresentHostFn = (alert: ActiveCallAlert) => Promise<AlertActionResult>
type OpenAppFn = (appId: string) => void

let presentHost: PresentHostFn | null = null
let openAppForAlert: OpenAppFn | null = null

function newAlertId(): string {
  return newId('alert')
}

function toSummary(record: StoredAlert): ScheduledAlertSummary {
  return {
    id: record.id,
    fireAt: record.fireAt,
    title: record.title,
    body: record.body,
    tag: record.tag,
  }
}

function parseFireAt(input: { at?: number; in?: number }): number {
  if (typeof input.at === 'number' && Number.isFinite(input.at)) {
    return Math.floor(input.at)
  }
  if (typeof input.in === 'number' && Number.isFinite(input.in)) {
    return Date.now() + Math.max(0, Math.floor(input.in))
  }
  throw new Error(t('errors.alerts.scheduleNeedsAtOrIn'))
}

function requireTitle(title: string | undefined): string {
  const trimmed = title?.trim()
  if (!trimmed) throw new Error(t('errors.alerts.emptyTitle'))
  return trimmed
}

/**
 * Bind host UI (CallAlertHost) and Accept → open app navigation.
 * Call once from App; returns unbind.
 */
export function bindCallAlertHost(
  present: PresentHostFn,
  openApp: OpenAppFn,
): () => void {
  presentHost = present
  openAppForAlert = openApp
  return () => {
    if (presentHost === present) presentHost = null
    if (openAppForAlert === openApp) openAppForAlert = null
  }
}

export function subscribeAlertActions(listener: AlertActionListener): () => void {
  actionListeners.add(listener)
  return () => {
    actionListeners.delete(listener)
  }
}

function emitAlertAction(
  detail: AlertActionResult & { appId: string; tag: string },
): void {
  for (const listener of actionListeners) {
    try {
      listener(detail)
    } catch (err) {
      console.error('[pocket] alert action listener failed', err)
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sepzap-alert-action', { detail }))
  }
}

async function showFullscreenAlert(
  record: Pick<
    StoredAlert,
    'id' | 'appId' | 'title' | 'body' | 'tag' | 'vibrate' | 'sound'
  >,
): Promise<AlertActionResult> {
  if (!presentHost) {
    console.error('[pocket] CallAlertHost not bound; dropping alert', record.id)
    return {
      id: record.id,
      action: 'dismiss',
      vibratePlayed: false,
      soundPlayed: false,
    }
  }

  const result = await presentHost({
    id: record.id,
    appId: record.appId,
    title: record.title,
    body: record.body,
    tag: record.tag,
    vibrate: record.vibrate,
    sound: record.sound,
  })

  if (result.action === 'accept' && openAppForAlert) {
    openAppForAlert(record.appId)
  }

  const detail = {
    ...result,
    appId: record.appId,
    tag: record.tag,
  }
  emitAlertAction(detail)
  return result
}

function clearTimer(id: string): void {
  const t = timers.get(id)
  if (t != null) {
    clearTimeout(t)
    timers.delete(id)
  }
}

function armTimer(record: StoredAlert): void {
  clearTimer(record.id)
  const delay = record.fireAt - Date.now()
  if (delay <= 0) {
    void fireScheduledAlert(record)
    return
  }
  const timeout = setTimeout(() => {
    void (async () => {
      const latest = (await listAlertsForApp(record.appId)).find(
        (r) => r.id === record.id,
      )
      if (latest) await fireScheduledAlert(latest)
    })()
  }, delay)
  timers.set(record.id, timeout)
}

async function fireScheduledAlert(record: StoredAlert): Promise<void> {
  clearTimer(record.id)
  await deleteAlert(record.id)
  await showFullscreenAlert(record)
}

export async function presentAlert(
  appId: string,
  input: PresentAlertInput,
): Promise<AlertActionResult> {
  const title = requireTitle(input.title)
  const id = newAlertId()
  return showFullscreenAlert({
    id,
    appId,
    title,
    body: input.body?.trim() || '',
    tag: input.tag?.trim() || `pocket-alert-${id}`,
    vibrate: input.vibrate !== false,
    sound: input.sound !== false,
  })
}

export async function scheduleAlert(
  appId: string,
  input: ScheduleAlertInput,
): Promise<ScheduledAlertSummary> {
  const title = requireTitle(input.title)
  const fireAt = parseFireAt(input)
  const id = input.id?.trim() || newAlertId()
  const vibrate = input.vibrate !== false
  const sound = input.sound !== false
  const body = input.body?.trim() || ''
  const tag = input.tag?.trim() || `pocket-alert-${id}`

  if (isAndroidShell() || isIosShell()) {
    if (!hasNativeAlertBridge()) {
      throw new Error(t('errors.alerts.androidScheduleUnsupported'))
    }
    const summary = await nativeAlertSchedule({
      id,
      appId,
      fireAt,
      title,
      body,
      tag,
      vibrate,
      sound,
    })
    // Mirror into IDB for SPA restore visibility when process stays alive.
    const record: StoredAlert = {
      id: summary.id,
      appId,
      fireAt: summary.fireAt,
      title: summary.title,
      body: summary.body,
      tag: summary.tag,
      vibrate,
      sound,
      createdAt: Date.now(),
    }
    await putAlert(record)
    // Native owns the alarm; do not also arm JS timer (would double-fire).
    clearTimer(record.id)
    return summary
  }

  const record: StoredAlert = {
    id,
    appId,
    fireAt,
    title,
    body,
    tag,
    vibrate,
    sound,
    createdAt: Date.now(),
  }
  await putAlert(record)
  armTimer(record)
  return toSummary(record)
}

export async function cancelAlertById(
  appId: string,
  id: string,
): Promise<boolean> {
  const trimmed = id.trim()
  if (!trimmed) return false

  if (isAndroidShell() || isIosShell()) {
    if (!hasNativeAlertBridge()) {
      throw new Error(t('errors.alerts.androidCancelUnsupported'))
    }
    const ok = await nativeAlertCancel(appId, trimmed)
    clearTimer(trimmed)
    await deleteAlert(trimmed)
    return ok
  }

  const existing = (await listAlertsForApp(appId)).find((r) => r.id === trimmed)
  if (!existing) return false
  clearTimer(trimmed)
  await deleteAlert(trimmed)
  return true
}

export async function cancelAllAlertsForApp(appId: string): Promise<number> {
  if (isAndroidShell() || isIosShell()) {
    if (!hasNativeAlertBridge()) {
      throw new Error(t('errors.alerts.androidCancelUnsupported'))
    }
    const n = await nativeAlertCancelAll(appId)
    const rows = await listAlertsForApp(appId)
    for (const row of rows) clearTimer(row.id)
    await clearAlertsForApp(appId)
    return n
  }

  const rows = await listAlertsForApp(appId)
  for (const row of rows) {
    clearTimer(row.id)
    await deleteAlert(row.id)
  }
  return rows.length
}

export async function listScheduledAlerts(
  appId: string,
): Promise<ScheduledAlertSummary[]> {
  if (isAndroidShell() || isIosShell()) {
    if (!hasNativeAlertBridge()) {
      throw new Error(t('errors.alerts.androidListUnsupported'))
    }
    return nativeAlertList(appId)
  }
  const rows = await listAlertsForApp(appId)
  return rows.map(toSummary)
}

function webAlertCapabilities(): AlertCapabilities {
  const notif =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  const notificationsEnabled = notif === 'granted'
  return {
    present: true,
    scheduleNative: false,
    canScheduleExact: false,
    notificationsEnabled,
    canUseFullScreenIntent: false,
    backgroundReliable: false,
    needsSettings: notificationsEnabled ? undefined : ['notifications'],
  }
}

export async function getAlertCapabilities(): Promise<AlertCapabilities> {
  if (hasNativeAlertBridge()) {
    return nativeAlertGetCapabilities()
  }
  return webAlertCapabilities()
}

function permissionFromCapabilities(cap: AlertCapabilities): AlertPermissionResult {
  let notifications: AlertPermissionResult['notifications'] = 'default'
  if (typeof Notification !== 'undefined') {
    notifications = Notification.permission as AlertPermissionResult['notifications']
  } else {
    notifications = 'unsupported'
  }
  if (cap.notificationsEnabled) notifications = 'granted'
  else if (notifications === 'granted') notifications = 'denied'
  return {
    notifications,
    canScheduleExact: cap.canScheduleExact,
    canUseFullScreenIntent: cap.canUseFullScreenIntent,
    needsSettings: cap.needsSettings,
  }
}

export async function requestAlertPermission(): Promise<AlertPermissionResult> {
  if (hasNativeAlertBridge()) {
    return new Promise((resolve) => {
      let settled = false
      let stopPerm = () => {}
      const finish = (result: AlertPermissionResult) => {
        if (settled) return
        settled = true
        stopPerm()
        clearTimeout(timer)
        resolve(result)
      }
      const onEvent = (ev: Event) => {
        const detail = (ev as CustomEvent<Record<string, unknown>>).detail
        if (!detail || typeof detail !== 'object') return
        finish({
          notifications:
            detail.notifications === 'granted' ||
            detail.notifications === 'denied' ||
            detail.notifications === 'default'
              ? detail.notifications
              : 'default',
          canScheduleExact: detail.canScheduleExact === true,
          canUseFullScreenIntent: detail.canUseFullScreenIntent === true,
          needsSettings: Array.isArray(detail.needsSettings)
            ? detail.needsSettings.filter((x): x is string => typeof x === 'string')
            : undefined,
        })
      }
      stopPerm = addHostCustomEventListener('sepzap-alert-permission', onEvent)
      const timer = setTimeout(() => {
        void getAlertCapabilities().then((cap) => finish(permissionFromCapabilities(cap)))
      }, ALERT_PERMISSION_WAIT_MS)
      try {
        nativeAlertTriggerPermissionRequest()
      } catch {
        finish({
          notifications: 'denied',
          canScheduleExact: false,
          canUseFullScreenIntent: false,
        })
      }
    })
  }

  if (typeof Notification === 'undefined') {
    return {
      notifications: 'unsupported',
      canScheduleExact: false,
      canUseFullScreenIntent: false,
    }
  }
  if (Notification.permission === 'granted') {
    return permissionFromCapabilities(await getAlertCapabilities())
  }
  if (Notification.permission === 'denied') {
    return permissionFromCapabilities(await getAlertCapabilities())
  }
  try {
    await Notification.requestPermission()
  } catch {
    /* keep current permission */
  }
  return permissionFromCapabilities(await getAlertCapabilities())
}

/**
 * Re-arm web timers after SPA boot. On Android shell, native AlarmManager
 * owns scheduling — only sync IDB rows for list/debug; do not arm JS timers.
 */
export async function restoreAllAlerts(): Promise<void> {
  const rows = await listAllAlerts()
  if (isAndroidShell() || isIosShell()) {
    // Native owns delivery; do not arm JS timers.
    for (const row of rows) clearTimer(row.id)
    return
  }
  for (const row of rows) {
    armTimer(row)
  }
}

export async function purgeAlertsForApp(appId: string): Promise<void> {
  const rows = await listAlertsForApp(appId)
  for (const row of rows) clearTimer(row.id)
  if (hasNativeAlertBridge()) {
    await nativeAlertCancelAll(appId)
  }
  await clearAlertsForApp(appId)
}

/** Invoked from Android shell when FSI / notification delivers an alert. */
export async function deliverNativeAlert(payload: {
  id?: string
  appId: string
  title: string
  body?: string
  tag?: string
  vibrate?: boolean
  sound?: boolean
}): Promise<AlertActionResult> {
  const id = payload.id?.trim() || newAlertId()
  await deleteAlert(id)
  if (hasNativeAlertBridge()) {
    try {
      await nativeAlertCancel(payload.appId, id)
    } catch {
      /* already fired / cancelled */
    }
  }
  return showFullscreenAlert({
    id,
    appId: payload.appId,
    title: requireTitle(payload.title),
    body: payload.body?.trim() || '',
    tag: payload.tag?.trim() || `pocket-alert-${id}`,
    vibrate: payload.vibrate !== false,
    sound: payload.sound !== false,
  })
}

export type AlertBridgeMethod =
  | 'present'
  | 'schedule'
  | 'cancel'
  | 'cancelAll'
  | 'list'
  | 'getCapabilities'
  | 'requestPermission'

export interface AlertBridgeRequest {
  source: 'sepzap-alert'
  type: 'request'
  id: number
  method: AlertBridgeMethod
  params?: Record<string, unknown>
}

export function isAlertBridgeRequest(data: unknown): data is AlertBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as AlertBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-alert') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleAlertBridgeRequest(
  appId: string,
  req: AlertBridgeRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'present': {
      const raw = req.params ?? {}
      return presentAlert(appId, {
        title: typeof raw.title === 'string' ? raw.title : '',
        body: typeof raw.body === 'string' ? raw.body : undefined,
        tag: typeof raw.tag === 'string' ? raw.tag : undefined,
        vibrate: typeof raw.vibrate === 'boolean' ? raw.vibrate : undefined,
        sound: typeof raw.sound === 'boolean' ? raw.sound : undefined,
      })
    }
    case 'schedule': {
      const raw = req.params ?? {}
      return scheduleAlert(appId, {
        id: typeof raw.id === 'string' ? raw.id : undefined,
        at: typeof raw.at === 'number' ? raw.at : undefined,
        in: typeof raw.in === 'number' ? raw.in : undefined,
        title: typeof raw.title === 'string' ? raw.title : '',
        body: typeof raw.body === 'string' ? raw.body : undefined,
        tag: typeof raw.tag === 'string' ? raw.tag : undefined,
        vibrate: typeof raw.vibrate === 'boolean' ? raw.vibrate : undefined,
        sound: typeof raw.sound === 'boolean' ? raw.sound : undefined,
      })
    }
    case 'cancel':
      return cancelAlertById(appId, String(req.params?.id || ''))
    case 'cancelAll':
      return cancelAllAlertsForApp(appId)
    case 'list':
      return listScheduledAlerts(appId)
    case 'getCapabilities':
      return getAlertCapabilities()
    case 'requestPermission':
      return requestAlertPermission()
    default:
      throw new Error(
        t('errors.alerts.unknownMethod', {
          method: String((req as AlertBridgeRequest).method),
        }),
      )
  }
}

/** Test helpers */
export function __resetAlertTimersForTests(): void {
  for (const id of timers.keys()) clearTimer(id)
}
