import type { AppRestorePoint, PocketApp } from '../types.ts'
import {
  getApp,
  getAppStorageSnapshot,
  getPocketDb,
  putApp,
  replaceAppStorage,
} from './db.ts'
import { listHarnessSessions } from './harness/store.ts'
import type { HarnessChatSession } from './harness/types.ts'
import { isHomeApp } from './homes.ts'
import { extractFilesFromSessionSources } from './llm/sessionFileRecover.ts'
import { isTrialApp } from './officialTemplates/trial.ts'

export function shouldCaptureRestorePoint(app: PocketApp): boolean {
  return !isTrialApp(app) && !isHomeApp(app) && !app.archivedAt
}

/** Menu may offer「回到更新前」; look up the sidecar only after the user picks it. */
export function shouldOfferRestoreLookup(
  app: PocketApp | null | undefined,
): boolean {
  return Boolean(app && !app.archivedAt && !isTrialApp(app) && !isHomeApp(app))
}

export function canRestoreApp(app: PocketApp | null | undefined): boolean {
  return Boolean(
    shouldOfferRestoreLookup(app) && (app?.restorePoint || app?.restorePointAt),
  )
}

export type RestoreLookupIo = {
  get?: (id: string) => Promise<PocketApp | undefined>
  getIdb?: (id: string) => Promise<PocketApp | undefined>
  getIdbPoint?: (id: string) => Promise<AppRestorePoint | undefined>
  listSessions?: () => Promise<HarnessChatSession[]>
}

export function leftoverHasFiles(
  app: PocketApp | null | undefined,
): boolean {
  return Boolean(app && Object.keys(app.files || {}).length > 0)
}

async function defaultGetIdbApp(id: string): Promise<PocketApp | undefined> {
  try {
    const db = await getPocketDb()
    if (!db.objectStoreNames.contains('apps')) return undefined
    return db.get('apps', id)
  } catch {
    return undefined
  }
}

async function defaultGetIdbPoint(
  id: string,
): Promise<AppRestorePoint | undefined> {
  try {
    const db = await getPocketDb()
    if (!db.objectStoreNames.contains('appRestorePoints')) return undefined
    const row = await db.get('appRestorePoints', id)
    return row?.point
  } catch {
    return undefined
  }
}

/** Last full body left in the pre-tree IndexedDB row, if the live files are gone. */
export async function lookupIdbLeftoverApp(
  app: PocketApp,
  io: RestoreLookupIo = {},
): Promise<PocketApp | null> {
  if (!shouldOfferRestoreLookup(app)) return null
  const getIdb = io.getIdb ?? defaultGetIdbApp
  const row = await getIdb(app.id)
  if (leftoverHasFiles(row)) return row ?? null
  const getPoint = io.getIdbPoint ?? defaultGetIdbPoint
  const point = await getPoint(app.id)
  if (!point?.files || Object.keys(point.files).length === 0) return null
  return {
    ...app,
    files: { ...point.files },
    entry: point.entry || app.entry,
  }
}

async function defaultListSessions(): Promise<HarnessChatSession[]> {
  try {
    return await listHarnessSessions()
  } catch {
    return []
  }
}

/** Replay write_file dumps from Session details / live Studio chat. */
export async function lookupSessionLeftoverApp(
  app: PocketApp,
  io: RestoreLookupIo = {},
): Promise<PocketApp | null> {
  if (!shouldOfferRestoreLookup(app)) return null
  const get = io.get ?? ((id: string) => getApp(id))
  const listSessions = io.listSessions ?? defaultListSessions
  const [live, sessions] = await Promise.all([
    get(app.id),
    listSessions(),
  ])
  const files = extractFilesFromSessionSources({
    appId: app.id,
    live,
    sessions,
  })
  if (Object.keys(files).length === 0) return null
  return {
    ...app,
    files,
    entry: live?.entry || app.entry,
  }
}

/** Sidecar, then leftover IDB body, then Session details tool dumps. */
export async function lookupRestorePreviousApp(
  app: PocketApp,
  io: RestoreLookupIo = {},
): Promise<PocketApp | null> {
  if (!shouldOfferRestoreLookup(app)) return null
  const get =
    io.get ?? ((id: string) => getApp(id, { restorePoint: true }))
  const full = await get(app.id)
  if (full?.restorePoint) return full
  return (
    (await lookupIdbLeftoverApp(app, io)) ??
    (await lookupSessionLeftoverApp(app, io))
  )
}

export function isAppRestorePoint(value: unknown): value is AppRestorePoint {
  if (!value || typeof value !== 'object') return false
  const point = value as AppRestorePoint
  return (
    typeof point.createdAt === 'number' &&
    typeof point.entry === 'string' &&
    Boolean(point.files) &&
    typeof point.files === 'object' &&
    Boolean(point.appStorage) &&
    typeof point.appStorage === 'object'
  )
}

export function captureCodeRestorePoint(
  app: PocketApp,
  appStorage: Record<string, string>,
  now = Date.now(),
): AppRestorePoint {
  return {
    createdAt: now,
    files: { ...app.files },
    entry: app.entry,
    packageVersion: app.packageVersion,
    packageKey: app.packageKey,
    description: app.description,
    ports: app.ports ? [...app.ports] : undefined,
    recordContractVersion: app.recordContractVersion,
    recordDeclaration: app.recordDeclaration,
    requestedCapabilities: app.requestedCapabilities
      ? [...app.requestedCapabilities]
      : undefined,
    acceptShare: app.acceptShare
      ? { mimeTypes: [...app.acceptShare.mimeTypes] }
      : undefined,
    acceptScan: app.acceptScan
      ? { prefixes: [...app.acceptScan.prefixes] }
      : undefined,
    acceptKeyboard: app.acceptKeyboard === true ? true : undefined,
    quickActions: app.quickActions
      ? app.quickActions.map((row) => ({ ...row }))
      : undefined,
    homeWidget: app.homeWidget ? { ...app.homeWidget } : undefined,
    preferredOrientation: app.preferredOrientation,
    themeColor: app.themeColor,
    colorScheme: app.colorScheme,
    icon: app.icon ? { ...app.icon } : undefined,
    origin: app.origin ? { ...app.origin } : undefined,
    appStorage: { ...appStorage },
  }
}

export function applyCodeRestorePoint(
  app: PocketApp,
  point: AppRestorePoint,
  now = Date.now(),
): PocketApp {
  return {
    ...app,
    files: { ...point.files },
    entry: point.entry,
    packageVersion: point.packageVersion,
    packageKey: point.packageKey ?? app.packageKey,
    description: point.description ?? app.description,
    ports: point.ports,
    recordContractVersion: point.recordContractVersion,
    recordDeclaration: point.recordDeclaration,
    requestedCapabilities: point.requestedCapabilities,
    acceptShare: point.acceptShare,
    acceptScan: point.acceptScan,
    acceptKeyboard: point.acceptKeyboard,
    quickActions: point.quickActions,
    homeWidget: point.homeWidget,
    preferredOrientation: point.preferredOrientation,
    themeColor: point.themeColor,
    colorScheme: point.colorScheme,
    icon: point.icon,
    origin: point.origin,
    updatedAt: now,
  }
}

export function swapRestorePoint(
  app: PocketApp,
  currentStorage: Record<string, string>,
  now = Date.now(),
): { app: PocketApp; storageToApply: Record<string, string> } {
  const point = app.restorePoint
  if (!point) throw new Error('restore_point_missing')
  const outgoing = captureCodeRestorePoint(app, currentStorage, now)
  const next = applyCodeRestorePoint(app, point, now)
  return {
    app: {
      ...next,
      restorePoint: outgoing,
      restorePointAt: outgoing.createdAt,
    },
    storageToApply: { ...point.appStorage },
  }
}

export function omitRestorePoint(app: PocketApp): PocketApp {
  if (!('restorePoint' in app) && !('restorePointAt' in app)) return app
  const { restorePoint: _ignored, restorePointAt: _at, ...rest } = app
  return rest
}

export { replaceAppStorage } from './db.ts'

export type InPlaceUpdateIo = {
  snapshotStorage?: (appId: string) => Promise<Record<string, string>>
  put?: (app: PocketApp) => Promise<unknown>
  versionStore?: import('./appVersions.ts').AppVersionStore | null
}

/** Persist an in-place code update and replace the single restore point. */
export async function writeInPlaceAppUpdate(
  existing: PocketApp,
  next: PocketApp,
  io: InPlaceUpdateIo = {},
): Promise<PocketApp> {
  const put = io.put ?? putApp
  const stripped = omitRestorePoint(next)
  const noteLinkedEdition = async (app: PocketApp) => {
    try {
      const pk = app.packageKey?.trim()
      if (!pk) return
      const { recordLocalFeatureEdition } = await import(
        './openApp/edition/index.ts'
      )
      recordLocalFeatureEdition({
        packageKey: pk,
        files: app.files || {},
        packageVersion: app.packageVersion || '1.0.0',
      })
    } catch {
      /* linked edition tip optional */
    }
  }
  if (!shouldCaptureRestorePoint(existing)) {
    await put(stripped)
    await noteLinkedEdition(stripped)
    return stripped
  }
  const snapshotStorage = io.snapshotStorage ?? getAppStorageSnapshot
  const storage = await snapshotStorage(existing.id)
  const restorePoint = captureCodeRestorePoint(existing, storage)
  const written = {
    ...stripped,
    restorePoint,
    restorePointAt: restorePoint.createdAt,
  }
  try {
    const { captureLiveAppVersion } = await import('./appVersionHost.ts')
    await captureLiveAppVersion({
      previous: existing,
      nextFiles: stripped.files || {},
      store: io.versionStore,
      storage,
    })
  } catch {
    /* sidecar optional when durable tree is not ready */
  }
  await put(written)
  await noteLinkedEdition(written)
  return written
}

export type RestorePreviousIo = {
  get?: (id: string) => Promise<PocketApp | undefined>
  put?: (app: PocketApp) => Promise<unknown>
  snapshotStorage?: (appId: string) => Promise<Record<string, string>>
  replaceStorage?: (
    appId: string,
    storage: Record<string, string>,
  ) => Promise<void>
}

/** Swap the live app with its restore point (code + storage). */
export async function restoreAppToPrevious(
  app: PocketApp,
  io: RestorePreviousIo = {},
): Promise<PocketApp> {
  const get = io.get ?? ((id: string) => getApp(id, { restorePoint: true }))
  const put = io.put ?? putApp
  const snapshotStorage = io.snapshotStorage ?? getAppStorageSnapshot
  const replaceStorage = io.replaceStorage ?? replaceAppStorage
  const latest = await get(app.id)
  if (!latest) throw new Error('restore_point_app_missing')
  if (latest.archivedAt) throw new Error('restore_point_archived')
  if (isTrialApp(latest)) throw new Error('restore_point_trial')
  const target = latest.restorePoint?.files ?? app.files
  if (latest.files['db-schema.json'] || target['db-schema.json']) {
    const { checkRecordHistory } = await import('./durableStore/recordHistory.ts')
    await checkRecordHistory(latest.id, latest.files, target)
  }
  if (!latest.restorePoint) {
    if (!leftoverHasFiles(app)) throw new Error('restore_point_missing')
    const revived = {
      ...latest,
      files: { ...app.files },
      entry: app.entry || latest.entry,
      updatedAt: Date.now(),
    }
    await put(revived)
    return revived
  }
  const currentStorage = await snapshotStorage(latest.id)
  const { app: next, storageToApply } = swapRestorePoint(latest, currentStorage)
  await replaceStorage(latest.id, storageToApply)
  await put(next)
  return next
}
