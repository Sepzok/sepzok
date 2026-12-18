import {
  WEB_PWA_BACKUP_FORMAT,
  WEB_PWA_BACKUP_INTERVAL_MS,
  WEB_PWA_BACKUP_VERSION,
  WEB_PWA_HAD_DATA_KEY,
  WEB_PWA_LAST_BACKUP_AT_KEY,
  WEB_PWA_RUNTIME_KEY_PREFIX,
  WEB_PWA_SNOOZE_DAY_KEY,
} from './constants.ts'

export type WebPwaBackupPayload = {
  format: typeof WEB_PWA_BACKUP_FORMAT
  version: typeof WEB_PWA_BACKUP_VERSION
  packageKey?: string
  appName?: string
  exportedAt: string
  storage: Record<string, string>
}

export function isAppStorageKeyExportable(key: string): boolean {
  return Boolean(key) && !key.startsWith(WEB_PWA_RUNTIME_KEY_PREFIX)
}

/** Collect business localStorage keys (exclude thin-runtime bookkeeping). */
export function collectExportableStorage(
  storage: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(storage)) {
    if (!isAppStorageKeyExportable(key)) continue
    if (typeof value !== 'string') continue
    out[key] = value
  }
  return out
}

export function buildWebPwaBackup(input: {
  storage: Record<string, string>
  packageKey?: string
  appName?: string
  now?: number
}): WebPwaBackupPayload {
  const now = input.now ?? Date.now()
  return {
    format: WEB_PWA_BACKUP_FORMAT,
    version: WEB_PWA_BACKUP_VERSION,
    packageKey: input.packageKey?.trim() || undefined,
    appName: input.appName?.trim() || undefined,
    exportedAt: new Date(now).toISOString(),
    storage: collectExportableStorage(input.storage),
  }
}

export function parseWebPwaBackup(raw: unknown): WebPwaBackupPayload | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  if (row.format !== WEB_PWA_BACKUP_FORMAT) return null
  if (row.version !== WEB_PWA_BACKUP_VERSION) return null
  if (!row.storage || typeof row.storage !== 'object') return null
  const storage: Record<string, string> = {}
  for (const [key, value] of Object.entries(
    row.storage as Record<string, unknown>,
  )) {
    if (!isAppStorageKeyExportable(key)) continue
    if (typeof value !== 'string') continue
    storage[key] = value
  }
  return {
    format: WEB_PWA_BACKUP_FORMAT,
    version: WEB_PWA_BACKUP_VERSION,
    packageKey:
      typeof row.packageKey === 'string' ? row.packageKey.trim() : undefined,
    appName: typeof row.appName === 'string' ? row.appName.trim() : undefined,
    exportedAt:
      typeof row.exportedAt === 'string'
        ? row.exportedAt
        : new Date().toISOString(),
    storage,
  }
}

export function serializeWebPwaBackup(payload: WebPwaBackupPayload): string {
  return `${JSON.stringify(payload, null, 2)}\n`
}

export type BackupReminderInput = {
  lastBackupAt: number | null
  snoozeDay: string | null
  hasBackupableData: boolean
  everHadBackupableData: boolean
  now?: number
  intervalMs?: number
}

function dayKey(ms: number): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * On-open reminder: show when there is backupable data and either never backed
 * up after first meaningful write, or last backup older than interval.
 * "Snooze today" suppresses until the next calendar day.
 */
export function shouldShowBackupReminder(input: BackupReminderInput): boolean {
  const now = input.now ?? Date.now()
  const interval = input.intervalMs ?? WEB_PWA_BACKUP_INTERVAL_MS
  if (!input.hasBackupableData && !input.everHadBackupableData) return false
  if (!input.hasBackupableData) return false
  if (input.snoozeDay && input.snoozeDay === dayKey(now)) return false
  if (input.lastBackupAt == null || !Number.isFinite(input.lastBackupAt)) {
    return true
  }
  return now - input.lastBackupAt >= interval
}

export function readBackupReminderState(storage: {
  getItem(key: string): string | null
}): {
  lastBackupAt: number | null
  snoozeDay: string | null
  everHadBackupableData: boolean
} {
  const rawLast = storage.getItem(WEB_PWA_LAST_BACKUP_AT_KEY)
  const last =
    rawLast != null && rawLast !== '' ? Number(rawLast) : Number.NaN
  return {
    lastBackupAt: Number.isFinite(last) ? last : null,
    snoozeDay: storage.getItem(WEB_PWA_SNOOZE_DAY_KEY),
    everHadBackupableData: storage.getItem(WEB_PWA_HAD_DATA_KEY) === '1',
  }
}

export {
  WEB_PWA_BACKUP_INTERVAL_MS,
  WEB_PWA_HAD_DATA_KEY,
  WEB_PWA_LAST_BACKUP_AT_KEY,
  WEB_PWA_SNOOZE_DAY_KEY,
}
