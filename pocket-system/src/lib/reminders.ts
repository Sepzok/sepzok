import { addHostCustomEventListener, isBridgeSource } from './bridgeChannel.ts'
import {
  clearRemindersForApp,
  deleteReminder,
  listAllReminders,
  listRemindersForApp,
  putReminder,
  type RemindMode,
  type StoredReminder,
} from './db'
import { t } from './i18n/runtime.ts'
import {
  canUseHostPermissions,
  getHostPermissionStatus,
  requestHostPermission,
} from './hostPermissions'
import { newId } from './id'
import {
  hasNativeRemindBridge,
  nativeRemindCancel,
  nativeRemindCancelAll,
  nativeRemindGetCapabilities,
  nativeRemindList,
  nativeRemindPresent,
  nativeRemindSchedule,
  nativeRemindTriggerPermissionRequest,
} from './remindNative'

export type RemindPermission = 'granted' | 'denied' | 'default' | 'unsupported'

export type { RemindMode }

export interface ScheduleReminderInput {
  id?: string
  /** Absolute fire time (ms since epoch). */
  at?: number
  /** Delay from now (ms). Use instead of `at`. */
  in?: number
  title: string
  body?: string
  tag?: string
  vibrate?: boolean
  /**
   * brief (default): auto-close ~6s.
   * persist: stay in the shade until tap/dismiss.
   */
  mode?: RemindMode
}

export interface ScheduledReminderSummary {
  id: string
  fireAt: number
  title: string
  body: string
  tag: string
  mode: RemindMode
}

const timers = new Map<string, ReturnType<typeof setTimeout>>()

const REMIND_PERMISSION_WAIT_MS = 60_000

/** Tray Notification auto-close for mode=brief. */
export const REMIND_NOTIFICATION_AUTO_CLOSE_MS = 6000

const closeTimers = new Map<object, ReturnType<typeof setTimeout>>()

function newReminderId(): string {
  return newId('remind')
}

/** Missing / empty → brief. Any other string throws (no silent fallback). */
export function parseRemindMode(raw: unknown): RemindMode {
  if (raw == null || raw === '') return 'brief'
  if (raw === 'brief' || raw === 'persist') return raw
  throw new Error(t('errors.remind.invalidMode'))
}

/**
 * Show a tray Notification. brief = auto-close; persist = stay until dismiss.
 * Exported for unit tests; production path is fireReminder → this.
 */
export function presentRemindTrayNotification(
  title: string,
  body: string,
  tag: string,
  mode: RemindMode = 'brief',
): void {
  if (typeof Notification === 'undefined') return
  const persist = mode === 'persist'
  try {
    const n = new Notification(title, {
      body: body || undefined,
      tag: tag || undefined,
      requireInteraction: persist,
    } as NotificationOptions & { renotify?: boolean })
    if (persist) return
    const prev = closeTimers.get(n)
    if (prev != null) clearTimeout(prev)
    const t = setTimeout(() => {
      closeTimers.delete(n)
      try {
        n.close()
      } catch {
        /* ignore */
      }
    }, REMIND_NOTIFICATION_AUTO_CLOSE_MS)
    closeTimers.set(n, t)
  } catch (err) {
    console.error('[pocket] reminder notification failed', err)
  }
}

export function getRemindPermission(): RemindPermission {
  // Android 13+: OS POST_NOTIFICATIONS is authoritative; Web Notification may lag.
  if (canUseHostPermissions()) {
    const host = getHostPermissionStatus('notifications')
    if (host === 'granted') return 'granted'
    if (host === 'prompt') {
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
        return 'denied'
      }
      return typeof Notification !== 'undefined'
        ? (Notification.permission as RemindPermission)
        : 'default'
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission as RemindPermission
}

export async function requestRemindPermission(): Promise<RemindPermission> {
  if (hasNativeRemindBridge()) {
    return new Promise((resolve) => {
      let settled = false
      let stopPerm = () => {}
      const finish = (perm: RemindPermission) => {
        if (settled) return
        settled = true
        stopPerm()
        clearTimeout(timer)
        resolve(perm)
      }
      const onEvent = (ev: Event) => {
        const detail = (ev as CustomEvent<Record<string, unknown>>).detail
        if (!detail || typeof detail !== 'object') return
        if (detail.notifications === 'granted') finish('granted')
        else if (detail.notifications === 'denied') finish('denied')
        else finish('default')
      }
      stopPerm = addHostCustomEventListener('sepzap-remind-permission', onEvent)
      const timer = setTimeout(() => {
        try {
          const cap = nativeRemindGetCapabilities()
          finish(cap.notificationsEnabled ? 'granted' : 'default')
        } catch {
          finish('default')
        }
      }, REMIND_PERMISSION_WAIT_MS)
      try {
        nativeRemindTriggerPermissionRequest()
      } catch {
        finish('denied')
      }
    })
  }
  if (canUseHostPermissions()) {
    const host = await requestHostPermission('notifications')
    if (host === 'granted') {
      // Best-effort align Web Notification permission when the API exists.
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        try {
          await Notification.requestPermission()
        } catch {
          /* native grant is enough to show tray on many WebViews */
        }
      }
      return 'granted'
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      return 'denied'
    }
    return host === 'unsupported' ? 'unsupported' : 'default'
  }
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  try {
    const result = await Notification.requestPermission()
    return result as RemindPermission
  } catch {
    return Notification.permission as RemindPermission
  }
}

function clearTimer(id: string): void {
  const t = timers.get(id)
  if (t != null) {
    clearTimeout(t)
    timers.delete(id)
  }
}

/**
 * Deliver a fired reminder. Android WebView Notification does not reach the
 * system shade — use native remindRpc there. Desktop keeps the Web tray API.
 */
export function deliverRemindNotification(input: {
  id?: string
  appId?: string
  title: string
  body: string
  tag: string
  vibrate?: boolean
  mode?: RemindMode
}): void {
  const mode = parseRemindMode(input.mode)
  if (hasNativeRemindBridge()) {
    nativeRemindPresent({
      id: input.id,
      appId: input.appId,
      title: input.title,
      body: input.body,
      tag: input.tag,
      vibrate: input.vibrate,
      mode,
      ...(mode === 'brief' ? { autoCloseMs: REMIND_NOTIFICATION_AUTO_CLOSE_MS } : {}),
    })
    return
  }
  presentRemindTrayNotification(input.title, input.body, input.tag, mode)
}

function fireReminder(record: StoredReminder): void {
  clearTimer(record.id)
  void deleteReminder(record.id)

  const webGranted =
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  const hostGranted =
    canUseHostPermissions() && getHostPermissionStatus('notifications') === 'granted'
  const native = hasNativeRemindBridge()
  if (!webGranted && !hostGranted) return
  if (!native && typeof Notification === 'undefined') return

  try {
    deliverRemindNotification({
      id: record.id,
      appId: record.appId,
      title: record.title,
      body: record.body,
      tag: record.tag || `pocket-remind-${record.id}`,
      vibrate: record.vibrate,
      mode: parseRemindMode(record.mode),
    })
  } catch (err) {
    console.error('[pocket] reminder notification failed', err)
    return
  }

  if (native) return

  // Chrome blocks Vibration API until sticky user activation; skip to avoid
  // [Intervention] console noise when the page has never been tapped.
  const ua = navigator.userActivation
  const canVibrate =
    typeof navigator.vibrate === 'function' &&
    (!ua || typeof ua.hasBeenActive !== 'boolean' || ua.hasBeenActive)
  if (record.vibrate && canVibrate) {
    try {
      navigator.vibrate([80, 40, 80])
    } catch {
      /* ignore */
    }
  }
}

function armTimer(record: StoredReminder): void {
  clearTimer(record.id)
  const delay = record.fireAt - Date.now()
  if (delay <= 0) {
    fireReminder(record)
    return
  }
  const timeout = setTimeout(() => {
    void (async () => {
      const latest = (await listRemindersForApp(record.appId)).find(
        (r) => r.id === record.id,
      )
      if (latest) fireReminder(latest)
    })()
  }, delay)
  timers.set(record.id, timeout)
}

function toSummary(record: StoredReminder): ScheduledReminderSummary {
  return {
    id: record.id,
    fireAt: record.fireAt,
    title: record.title,
    body: record.body,
    tag: record.tag,
    mode: parseRemindMode(record.mode),
  }
}

export async function scheduleReminder(
  appId: string,
  input: ScheduleReminderInput,
): Promise<ScheduledReminderSummary> {
  const title = input.title?.trim()
  if (!title) {
    throw new Error('提醒标题不能为空')
  }

  let fireAt: number
  if (typeof input.at === 'number' && Number.isFinite(input.at)) {
    fireAt = Math.floor(input.at)
  } else if (typeof input.in === 'number' && Number.isFinite(input.in)) {
    fireAt = Date.now() + Math.max(0, Math.floor(input.in))
  } else {
    throw new Error('schedule 需要 at（绝对时间戳）或 in（延迟毫秒）')
  }

  const id = input.id?.trim() || newReminderId()
  const mode = parseRemindMode(input.mode)
  const record: StoredReminder = {
    id,
    appId,
    fireAt,
    title,
    body: input.body?.trim() || '',
    tag: input.tag?.trim() || `pocket-remind-${id}`,
    vibrate: input.vibrate !== false,
    createdAt: Date.now(),
    mode,
  }

  if (hasNativeRemindBridge()) {
    const summary = nativeRemindSchedule({
      id,
      appId,
      fireAt,
      title,
      body: record.body,
      tag: record.tag,
      vibrate: record.vibrate,
      mode,
      ...(mode === 'brief' ? { autoCloseMs: REMIND_NOTIFICATION_AUTO_CLOSE_MS } : {}),
    })
    const stored: StoredReminder = {
      ...record,
      id: summary.id,
      fireAt: summary.fireAt,
      title: summary.title,
      body: summary.body,
      tag: summary.tag,
      mode: summary.mode,
    }
    await putReminder(stored)
    clearTimer(stored.id)
    return toSummary(stored)
  }

  await putReminder(record)
  armTimer(record)
  return toSummary(record)
}

export async function cancelReminderById(
  appId: string,
  id: string,
): Promise<boolean> {
  const trimmed = id.trim()
  if (!trimmed) return false
  if (hasNativeRemindBridge()) {
    const ok = nativeRemindCancel(appId, trimmed)
    clearTimer(trimmed)
    await deleteReminder(trimmed)
    return ok
  }
  const existing = (await listRemindersForApp(appId)).find((r) => r.id === trimmed)
  if (!existing) return false
  clearTimer(trimmed)
  await deleteReminder(trimmed)
  return true
}

export async function cancelAllRemindersForApp(appId: string): Promise<number> {
  if (hasNativeRemindBridge()) {
    const n = nativeRemindCancelAll(appId)
    const rows = await listRemindersForApp(appId)
    for (const row of rows) {
      clearTimer(row.id)
      await deleteReminder(row.id)
    }
    return n
  }
  const rows = await listRemindersForApp(appId)
  for (const row of rows) {
    clearTimer(row.id)
    await deleteReminder(row.id)
  }
  return rows.length
}

export async function listScheduledReminders(
  appId: string,
): Promise<ScheduledReminderSummary[]> {
  if (hasNativeRemindBridge()) {
    return nativeRemindList(appId)
  }
  const rows = await listRemindersForApp(appId)
  return rows.map(toSummary)
}

export async function restoreAllReminders(): Promise<void> {
  const rows = await listAllReminders()
  if (hasNativeRemindBridge()) {
    // Native AlarmManager + SharedPreferences own delivery; do not arm JS timers.
    // Leftover IDB rows only fill gaps from older builds.
    for (const row of rows) clearTimer(row.id)
    const existing = new Set<string>()
    const appIds = [...new Set(rows.map((r) => r.appId))]
    for (const appId of appIds) {
      try {
        for (const n of nativeRemindList(appId)) existing.add(n.id)
      } catch (err) {
        console.error('[pocket] list native reminders failed', err)
      }
    }
    const now = Date.now()
    for (const row of rows) {
      if (existing.has(row.id)) continue
      if (row.fireAt <= now) {
        await deleteReminder(row.id)
        continue
      }
      try {
        const mode = parseRemindMode(row.mode)
        nativeRemindSchedule({
          id: row.id,
          appId: row.appId,
          fireAt: row.fireAt,
          title: row.title,
          body: row.body,
          tag: row.tag,
          vibrate: row.vibrate,
          mode,
          ...(mode === 'brief' ? { autoCloseMs: REMIND_NOTIFICATION_AUTO_CLOSE_MS } : {}),
        })
      } catch (err) {
        console.error('[pocket] migrate reminder to native alarm failed', err)
      }
    }
    return
  }
  for (const row of rows) {
    armTimer(row)
  }
}

export async function purgeRemindersForApp(appId: string): Promise<void> {
  const rows = await listRemindersForApp(appId)
  for (const row of rows) {
    clearTimer(row.id)
  }
  if (hasNativeRemindBridge()) {
    nativeRemindCancelAll(appId)
  }
  await clearRemindersForApp(appId)
}

export type RemindBridgeMethod =
  | 'getPermission'
  | 'requestPermission'
  | 'schedule'
  | 'cancel'
  | 'cancelAll'
  | 'list'

export interface RemindBridgeRequest {
  source: 'sepzap-remind'
  type: 'request'
  id: number
  method: RemindBridgeMethod
  params?: Record<string, unknown>
}

export function isRemindBridgeRequest(data: unknown): data is RemindBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as RemindBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-remind') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export async function handleRemindBridgeRequest(
  appId: string,
  req: RemindBridgeRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'getPermission':
      return getRemindPermission()
    case 'requestPermission':
      return requestRemindPermission()
    case 'schedule': {
      const raw = req.params ?? {}
      const input: ScheduleReminderInput = {
        id: typeof raw.id === 'string' ? raw.id : undefined,
        at: typeof raw.at === 'number' ? raw.at : undefined,
        in: typeof raw.in === 'number' ? raw.in : undefined,
        title: typeof raw.title === 'string' ? raw.title : '',
        body: typeof raw.body === 'string' ? raw.body : undefined,
        tag: typeof raw.tag === 'string' ? raw.tag : undefined,
        vibrate: typeof raw.vibrate === 'boolean' ? raw.vibrate : undefined,
        mode: parseRemindMode(raw.mode),
      }
      return scheduleReminder(appId, input)
    }
    case 'cancel':
      return cancelReminderById(appId, String(req.params?.id || ''))
    case 'cancelAll':
      return cancelAllRemindersForApp(appId)
    case 'list':
      return listScheduledReminders(appId)
    default:
      throw new Error(`未知提醒方法：${String((req as RemindBridgeRequest).method)}`)
  }
}
