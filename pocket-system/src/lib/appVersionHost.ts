import type { AppFileMap, PocketApp } from '../types.ts'
import {
  applyMigrationsToward,
  applyWorkspaceMigrations,
  formatStorageIndex,
  type StorageBag,
} from './appDataMigrate.ts'
import {
  capturePreviousVersion,
  restoreAppVersion,
  recordSettingsFor,
  snapshotAppVersion,
  pushAppVersion,
  type AppVersionMeta,
  type AppVersionRecord,
  type AppVersionStore,
} from './appVersions.ts'
export type { AppVersionMeta, AppVersionRecord, AppVersionStore } from './appVersions.ts'
import { shouldCaptureRestorePoint } from './appRestorePoint.ts'
import {
  getApp,
  getAppStorageSnapshot,
  getAppVersionStore,
  putApp,
  replaceAppStorage,
} from './db.ts'

export async function resolveAppVersionStore(
  appId: string,
  store?: AppVersionStore | null,
): Promise<AppVersionStore | null> {
  if (store) return store
  return getAppVersionStore(appId)
}

export async function captureLiveAppVersion(input: {
  previous: PocketApp
  nextFiles: AppFileMap
  store?: AppVersionStore | null
  storage?: StorageBag
  label?: string
  now?: number
}): Promise<AppVersionMeta | null> {
  if (!shouldCaptureRestorePoint(input.previous)) return null
  const store = await resolveAppVersionStore(input.previous.id, input.store)
  if (!store) return null
  const storage =
    input.storage ?? (await getAppStorageSnapshot(input.previous.id))
  return capturePreviousVersion({
    store,
    previous: input.previous,
    nextFiles: input.nextFiles,
    storage,
    label: input.label,
    now: input.now,
  })
}

export async function listAppVersionMetas(
  appId: string,
  store?: AppVersionStore | null,
): Promise<AppVersionMeta[]> {
  const resolved = await resolveAppVersionStore(appId, store)
  if (!resolved) return []
  const index = await resolved.readIndex()
  return index.versions
}

export async function commitLabeledAppVersion(input: {
  app: PocketApp
  label: string
  store?: AppVersionStore | null
  storage?: StorageBag
  now?: number
}): Promise<AppVersionMeta | null> {
  if (!shouldCaptureRestorePoint(input.app)) return null
  const store = await resolveAppVersionStore(input.app.id, input.store)
  if (!store) return null
  const storage = input.storage ?? (await getAppStorageSnapshot(input.app.id))
  const record = snapshotAppVersion({
    recordSettings: recordSettingsFor(input.app),
    files: input.app.files || {},
    entry: input.app.entry,
    storage,
    packageVersion: input.app.packageVersion,
    createPlan: input.app.createPlan,
    appSpec: input.app.appSpec,
    label: input.label,
    includeStorage: true,
    now: input.now,
  })
  return pushAppVersion(store, record)
}

export async function restoreAppVersionById(
  app: PocketApp,
  versionId: string,
  store?: AppVersionStore | null,
): Promise<PocketApp> {
  const resolved = await resolveAppVersionStore(app.id, store)
  if (!resolved) throw new Error('restore_version_unavailable')
  const latest = (await getApp(app.id, { restorePoint: true })) ?? app
  return restoreAppVersion(latest, versionId, {
    store: resolved,
    snapshotStorage: getAppStorageSnapshot,
    replaceStorage: replaceAppStorage,
    applyData: applyMigrationsToward,
    put: putApp,
  })
}

export async function migrateLiveAppStorage(
  appId: string,
  files: AppFileMap,
  storage: StorageBag,
): Promise<{ storage: StorageBag; changed: boolean; error?: string }> {
  try {
    const result = applyWorkspaceMigrations(files, storage)
    if (result.changed) await replaceAppStorage(appId, result.storage)
    return { storage: result.storage, changed: result.changed }
  } catch (err) {
    return {
      storage,
      changed: false,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

export function formatAppVersionWhen(
  createdAt: number,
  locale: string,
): string {
  try {
    return new Date(createdAt).toLocaleString(locale === 'en' ? 'en' : 'zh-CN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return String(createdAt)
  }
}

export function formatVersionIndexLines(rows: AppVersionMeta[]): string {
  if (!rows.length) return '（空）'
  return rows
    .map((row) => {
      const label = row.label ? ` ${row.label}` : ''
      const snap = row.hasStorageSnapshot ? ' 含记录快照' : ''
      return `${row.id} 格式${row.dataSchema}${label}${snap}`
    })
    .join('\n')
}

export function formatAppStorageIndex(storage: StorageBag): string {
  return formatStorageIndex(storage)
}

export async function readAppVersionRecord(
  appId: string,
  versionId: string,
  store?: AppVersionStore | null,
): Promise<AppVersionRecord | null> {
  const resolved = await resolveAppVersionStore(appId, store)
  if (!resolved) return null
  return resolved.readRecord(versionId)
}
