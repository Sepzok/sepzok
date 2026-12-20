import type { AppFileMap, PocketApp } from '../types.ts'
import {
  expectedDataSchema,
  readStoredSchema,
  type StorageBag,
} from './appDataMigrate.ts'
import {
  captureCodeRestorePoint,
  shouldCaptureRestorePoint,
  type InPlaceUpdateIo,
} from './appRestorePoint.ts'
import type { AppSpec } from './studio/appSpec.ts'
import type { CreatePlan } from './studio/createPlan.ts'
import { isPlanDocPath } from './studio/planFiles.ts'
import {
  hydrateAppSpecFromFiles,
  hydrateCreatePlanFromFiles,
  syncPlanDocumentsToFiles,
} from './studio/planSync.ts'

export const APP_VERSION_FILE_CAP = 8
export const APP_VERSION_STORAGE_CAP = 3

export type AppVersionMeta = {
  id: string
  createdAt: number
  label?: string
  dataSchema: number
  filesHash: string
  hasStorageSnapshot: boolean
  entry: string
  packageVersion?: string
}

export function recordSettingsFor(app: RecordSettings & Pick<PocketApp,"files">):RecordSettings | undefined {
  if (!app.files?.['db-schema.json'] && !app.recordContractVersion && !app.recordDeclaration &&
    !app.requestedCapabilities?.some(r => ['sepzok-store', 'sepzok-session'].includes(r.connectionId))) return undefined
  return {recordContractVersion:app.recordContractVersion,recordDeclaration:app.recordDeclaration,requestedCapabilities:app.requestedCapabilities}
}

type RecordSettings = Pick<PocketApp,'recordContractVersion'|'recordDeclaration'|'requestedCapabilities'>
export type AppVersionRecord = AppVersionMeta & {
  recordSettings?: RecordSettings
  files: AppFileMap
  appStorage?: StorageBag
  createPlan?: CreatePlan
  appSpec?: AppSpec
}

function cloneJson<T>(value: T | null | undefined): T | undefined {
  if (value == null) return undefined
  return JSON.parse(JSON.stringify(value)) as T
}

export type AppVersionIndex = {
  versions: AppVersionMeta[]
}

export type AppVersionStore = {
  readIndex: () => Promise<AppVersionIndex>
  writeIndex: (index: AppVersionIndex) => Promise<void>
  writeRecord: (record: AppVersionRecord) => Promise<void>
  readRecord: (id: string) => Promise<AppVersionRecord | null>
  deleteRecord: (id: string) => Promise<void>
}

export function emptyVersionIndex(): AppVersionIndex {
  return { versions: [] }
}

export function hashAppFiles(files: AppFileMap): string {
  const keys = Object.keys(files).sort()
  let h = 2166136261
  for (const key of keys) {
    const s = `${key}\0${files[key] ?? ''}`
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
  }
  return (h >>> 0).toString(16)
}

/** Code/data files only — plan.md / plans/<n>.md ride along and must not mint a version. */
export function hashAppCodeFiles(files: AppFileMap): string {
  const code: AppFileMap = {}
  for (const [path, body] of Object.entries(files)) {
    if (isPlanDocPath(path)) continue
    code[path] = body
  }
  return hashAppFiles(code)
}

export function makeVersionId(createdAt: number, filesHash: string): string {
  return `v-${createdAt.toString(36)}-${filesHash.slice(0, 6)}`
}

export function sanitizeVersionId(raw: string): string | null {
  const id = String(raw || '').trim()
  if (!id || id.includes('..') || id.includes('/') || id.includes('\\') || id.includes('\0')) {
    return null
  }
  if (!/^[A-Za-z0-9._-]+$/.test(id)) return null
  return id
}

export function versionMetaOf(record: AppVersionRecord): AppVersionMeta {
  return {
    id: record.id,
    createdAt: record.createdAt,
    label: record.label,
    dataSchema: record.dataSchema,
    filesHash: record.filesHash,
    hasStorageSnapshot: Boolean(record.appStorage),
    entry: record.entry,
    packageVersion: record.packageVersion,
  }
}

export function pruneVersionIndex(
  index: AppVersionIndex,
): { index: AppVersionIndex; dropIds: string[]; stripStorageIds: string[] } {
  const versions = [...index.versions]
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((row) => ({ ...row }))
  const dropIds: string[] = []
  const kept = versions.filter((row, i) => {
    if (i < APP_VERSION_FILE_CAP) return true
    dropIds.push(row.id)
    return false
  })
  const stripStorageIds: string[] = []
  let storageKept = 0
  for (const row of kept) {
    if (!row.hasStorageSnapshot) continue
    storageKept += 1
    if (storageKept > APP_VERSION_STORAGE_CAP) {
      stripStorageIds.push(row.id)
      row.hasStorageSnapshot = false
    }
  }
  return { index: { versions: kept }, dropIds, stripStorageIds }
}

export function snapshotAppVersion(input: {
  recordSettings?: RecordSettings
  files: AppFileMap
  entry: string
  storage?: StorageBag
  dataSchema?: number
  packageVersion?: string
  createPlan?: CreatePlan
  appSpec?: AppSpec
  label?: string
  includeStorage: boolean
  now?: number
}): AppVersionRecord {
  const createdAt = input.now ?? Date.now()
  const files = { ...input.files }
  const filesHash = hashAppFiles(files)
  const dataSchema =
    input.dataSchema ??
    expectedDataSchema(files) ??
    (input.storage ? readStoredSchema(input.storage) : 1)
  const createPlan = cloneJson(input.createPlan)
  const appSpec = cloneJson(input.appSpec)
  return {
    id: makeVersionId(createdAt, filesHash),
    createdAt,
    label: input.label?.trim() || undefined,
    dataSchema,
    filesHash,
    ...(input.recordSettings ? {recordSettings:cloneJson(input.recordSettings)} : {}),
    hasStorageSnapshot: Boolean(input.includeStorage && input.storage),
    entry: input.entry || 'index.html',
    packageVersion: input.packageVersion,
    files,
    appStorage:
      input.includeStorage && input.storage ? { ...input.storage } : undefined,
    ...(createPlan ? { createPlan } : {}),
    ...(appSpec ? { appSpec } : {}),
  }
}

export async function pushAppVersion(
  store: AppVersionStore,
  record: AppVersionRecord,
): Promise<AppVersionMeta> {
  const index = await store.readIndex()
  const latest = index.versions[0]
  if (latest && latest.filesHash === record.filesHash && !record.label) {
    return latest
  }
  await store.writeRecord(record)
  const next: AppVersionIndex = {
    versions: [versionMetaOf(record), ...index.versions.filter((row) => row.id !== record.id)],
  }
  const pruned = pruneVersionIndex(next)
  for (const id of pruned.dropIds) await store.deleteRecord(id)
  for (const id of pruned.stripStorageIds) {
    const existing = await store.readRecord(id)
    if (!existing) continue
    const { appStorage: _ignored, ...rest } = existing
    await store.writeRecord({ ...rest, hasStorageSnapshot: false })
  }
  await store.writeIndex(pruned.index)
  return versionMetaOf(record)
}

export function schemaChanged(
  previousFiles: AppFileMap,
  nextFiles: AppFileMap,
  previousStorage?: StorageBag,
): boolean {
  const prev =
    expectedDataSchema(previousFiles) ??
    (previousStorage ? readStoredSchema(previousStorage) : 1)
  const next = expectedDataSchema(nextFiles) ?? prev
  return prev !== next
}

export function autoVersionLabel(
  previous: Pick<PocketApp, 'createPlan'>,
  existingVersions: readonly AppVersionMeta[],
): string {
  const used = new Set(
    existingVersions
      .map((row) => row.label?.trim())
      .filter((s): s is string => Boolean(s)),
  )
  const planEdition = previous.createPlan?.edition
  if (
    typeof planEdition === 'number' &&
    Number.isFinite(planEdition) &&
    planEdition >= 1
  ) {
    const candidate = `v${Math.floor(planEdition)}`
    if (!used.has(candidate)) return candidate
  }
  let n = existingVersions.length + 1
  while (used.has(`v${n}`)) n += 1
  return `v${n}`
}

export async function capturePreviousVersion(input: {
  store: AppVersionStore
  previous: Pick<
    PocketApp,
    'files' | 'entry' | 'packageVersion' | 'createPlan' | 'appSpec'
  >
  nextFiles: AppFileMap
  storage: StorageBag
  label?: string
  now?: number
}): Promise<AppVersionMeta | null> {
  const prevHash = hashAppCodeFiles(input.previous.files || {})
  const nextHash = hashAppCodeFiles(input.nextFiles)
  if (prevHash === nextHash && !input.label) return null
  const existing = await input.store.readIndex()
  const label =
    input.label?.trim() || autoVersionLabel(input.previous, existing.versions)
  const includeStorage = schemaChanged(
    input.previous.files || {},
    input.nextFiles,
    input.storage,
  )
  const record = snapshotAppVersion({
    recordSettings: recordSettingsFor(input.previous),
    files: input.previous.files || {},
    entry: input.previous.entry,
    storage: input.storage,
    packageVersion: input.previous.packageVersion,
    createPlan: input.previous.createPlan,
    appSpec: input.previous.appSpec,
    label,
    includeStorage,
    now: input.now,
  })
  return pushAppVersion(input.store, record)
}

export type RestoreAppVersionIo = InPlaceUpdateIo & {
  store: AppVersionStore
  readRecordHead?: () => string | null
  snapshotStorage: (appId: string) => Promise<StorageBag>
  replaceStorage: (appId: string, storage: StorageBag) => Promise<void>
  applyData: (
    files: AppFileMap,
    storage: StorageBag,
    targetSchema: number,
  ) => StorageBag
  put: (app: PocketApp) => Promise<unknown>
}

export async function restoreAppVersion(
  app: PocketApp,
  versionId: string,
  io: RestoreAppVersionIo,
  now = Date.now(),
): Promise<PocketApp> {
  if (!shouldCaptureRestorePoint(app)) {
    throw new Error('restore_version_forbidden')
  }
  const safeId = sanitizeVersionId(versionId)
  if (!safeId) throw new Error('restore_version_missing')
  const record = await io.store.readRecord(safeId)
  if (!record?.files || !Object.keys(record.files).length) {
    throw new Error('restore_version_missing')
  }
  if (record.recordSettings?.recordContractVersion != null && record.recordSettings.recordContractVersion !== 1)
    throw Error('请先更新应用')
  if (app.files['db-schema.json'] || record.files['db-schema.json']) {
    const { checkRecordHistory } = await import('./durableStore/recordHistory.ts')
    await checkRecordHistory(app.id, app.files, record.files, io.readRecordHead)
  }
  const liveStorage = await io.snapshotStorage(app.id)
  await capturePreviousVersion({
    store: io.store,
    previous: app,
    nextFiles: record.files,
    storage: liveStorage,
    now,
  })
  let storageToApply: StorageBag
  if (record.appStorage) {
    storageToApply = { ...record.appStorage }
  } else {
    const from = readStoredSchema(liveStorage)
    const scriptFiles = record.dataSchema > from ? record.files : app.files
    storageToApply = io.applyData(scriptFiles, liveStorage, record.dataSchema)
  }
  await io.replaceStorage(app.id, storageToApply)
  const point = captureCodeRestorePoint(app, liveStorage, now)
  const restoredFiles = { ...record.files }
  const createPlan =
    cloneJson(record.createPlan) ??
    hydrateCreatePlanFromFiles(restoredFiles)
  const appSpec =
    cloneJson(record.appSpec) ?? hydrateAppSpecFromFiles(restoredFiles)
  const files = syncPlanDocumentsToFiles(restoredFiles, createPlan, appSpec)
  const written = {
    ...app,
    // A snapshot predating v1 must continue to accept collection calls.
    recordContractVersion: record.recordSettings?.recordContractVersion,
    ...(record.recordSettings && {
      recordDeclaration: record.recordSettings.recordDeclaration,
      requestedCapabilities: record.recordSettings.requestedCapabilities,
    }),
    files,
    entry: record.entry || app.entry,
    packageVersion: record.packageVersion ?? app.packageVersion,
    createPlan,
    appSpec,
    restorePoint: point,
    restorePointAt: point.createdAt,
    updatedAt: now,
  }
  await io.put(written)
  return written
}
