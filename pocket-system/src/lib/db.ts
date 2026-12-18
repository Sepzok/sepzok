import { hydrateLocalReferences } from './assetKits/local.ts'
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { t } from './i18n/runtime.ts'
import { assertAppStorageValue } from './appStoragePayload.ts'
import type { AppRestorePoint, PocketApp, UserSkinRecord } from '../types'
import type { AppAccessGrant } from './appAccess/types'
import type { HarnessChatSession, HarnessRule } from './harness/types'
import { buildEmptyApp } from './durableStore/emptyApp.ts'
import {
  mergeListStubWrite,
  resolveHydratedApp,
  RESTORE_POINT_PEEL_BATCH,
  takeEmbeddedRestorePoint,
  yieldListPeel,
} from './appListRow.ts'
import { runWhenHostIdle } from './hostUiLane.ts'
import { compactExternalAssetKitFiles } from './assetKits/stub.ts'

function compactAppAssetKitFiles(app: PocketApp): PocketApp {
  if (!app.files || typeof app.files !== 'object') return app
  const files = compactExternalAssetKitFiles(app.files)
  let changed = false
  for (const path of Object.keys(files)) {
    if (files[path] !== app.files[path]) {
      changed = true
      break
    }
  }
  if (!changed) return app
  return { ...app, files }
}

interface AppStorageRow {
  id: string
  appId: string
  key: string
  value: string
}

export type RemindMode = 'brief' | 'persist'

export interface StoredReminder {
  id: string
  appId: string
  fireAt: number
  title: string
  body: string
  tag: string
  vibrate: boolean
  createdAt: number
  /** Missing on older rows → treat as brief. */
  mode?: RemindMode
}

/** Fullscreen call-style alert (pocket.alert); separate from tray reminders. */
export interface StoredAlert {
  id: string
  appId: string
  fireAt: number
  title: string
  body: string
  tag: string
  vibrate: boolean
  sound: boolean
  createdAt: number
}

interface PocketDB extends DBSchema {
  apps: {
    key: string
    value: PocketApp
    indexes: { 'by-updated': number }
  }
  appStorage: {
    key: string
    value: AppStorageRow
    indexes: { 'by-app': string }
  }
  reminders: {
    key: string
    value: StoredReminder
    indexes: { 'by-app': string; 'by-fire': number }
  }
  alerts: {
    key: string
    value: StoredAlert
    indexes: { 'by-app': string; 'by-fire': number }
  }
  skins: {
    key: string
    value: UserSkinRecord
    indexes: { 'by-updated': number }
  }
  iconCache: {
    key: string
    value: CachedIconRow
  }
  /** Baked PNG data URLs for host list icons (key = id|color|background|px|look). */
  iconPngCache: {
    key: string
    value: CachedIconPngRow
  }
  chatSessions: {
    key: string
    value: HarnessChatSession
    indexes: { 'by-updated': number; 'by-app': string }
  }
  harnessRules: {
    key: string
    value: HarnessRule
    indexes: { 'by-updated': number }
  }
  /** Host-agent only: allow summarize_code for a target app (SPA-local). */
  appAccessGrants: {
    key: string
    value: AppAccessGrant
    indexes: { 'by-target': string }
  }
  /** Binary .pplay payload for library play games (kept out of PocketApp.files). */
  playPackages: {
    key: string
    value: ArrayBuffer
  }
  /** Binary .pvox payloads for voxel worlds (kept out of PocketApp.files). */
  voxelPackages: {
    key: string
    value: ArrayBuffer
  }
  /** Previous code+storage pair; kept off the apps row so listApps stays light. */
  appRestorePoints: {
    key: string
    value: { appId: string; point: AppRestorePoint }
  }
  /** Studio LLM event sidecar (jsonl text). Fallback when durable tree is not ready. */
  llmTraces: {
    key: string
    value: { sessionId: string; text: string; updatedAt: number }
  }
}

/** Lucide / seed SVG path markup cached after CDN fetch or seed. */
export interface CachedIconRow {
  id: string
  paths: string
  updatedAt: number
}

/** Display PNG for a painted catalog icon (not path markup). */
export interface CachedIconPngRow {
  key: string
  png: string
  updatedAt: number
}

const DB_NAME = 'pocket-runtime'
const DB_VERSION = 15

const storageRowKey = (appId: string, key: string) => `${appId}\x1f${key}`

let dbPromise: Promise<IDBPDatabase<PocketDB>> | null = null

/** Shared IDB handle (harness store + apps). */
export function getPocketDb() {
  if (!dbPromise) {
    dbPromise = openDB<PocketDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const store = db.createObjectStore('apps', { keyPath: 'id' })
          store.createIndex('by-updated', 'updatedAt')
        }
        if (oldVersion < 2) {
          const storage = db.createObjectStore('appStorage', { keyPath: 'id' })
          storage.createIndex('by-app', 'appId')
        }
        if (oldVersion < 3) {
          const reminders = db.createObjectStore('reminders', { keyPath: 'id' })
          reminders.createIndex('by-app', 'appId')
          reminders.createIndex('by-fire', 'fireAt')
        }
        if (oldVersion < 4) {
          const skins = db.createObjectStore('skins', { keyPath: 'id' })
          skins.createIndex('by-updated', 'updatedAt')
        }
        if (oldVersion < 5) {
          db.createObjectStore('iconCache', { keyPath: 'id' })
        }
        if (oldVersion < 6) {
          const alerts = db.createObjectStore('alerts', { keyPath: 'id' })
          alerts.createIndex('by-app', 'appId')
          alerts.createIndex('by-fire', 'fireAt')
        }
        if (oldVersion < 7) {
          const sessions = db.createObjectStore('chatSessions', {
            keyPath: 'id',
          })
          sessions.createIndex('by-updated', 'updatedAt')
          sessions.createIndex('by-app', 'appId')
          const rules = db.createObjectStore('harnessRules', { keyPath: 'id' })
          rules.createIndex('by-updated', 'updatedAt')
        }
        if (oldVersion < 8) {
          const grants = db.createObjectStore('appAccessGrants', {
            keyPath: 'id',
          })
          grants.createIndex('by-target', 'targetAppId')
        }
        if (oldVersion >= 9 && oldVersion < 15) {
          const raw = db as unknown as IDBPDatabase
          if (raw.objectStoreNames.contains('mascots')) {
            raw.deleteObjectStore('mascots')
          }
        }
        if (oldVersion < 10) {
          db.createObjectStore('playPackages')
        }
        if (oldVersion < 11) {
          db.createObjectStore('appRestorePoints', { keyPath: 'appId' })
        }
        if (oldVersion < 12) {
          db.createObjectStore('iconPngCache', { keyPath: 'key' })
        }
        if (oldVersion < 13) {
          db.createObjectStore('llmTraces', { keyPath: 'sessionId' })
        }
        if (oldVersion < 14) {
          db.createObjectStore('voxelPackages')
        }
      },
    })
  }
  return dbPromise
}

function getDb() {
  return getPocketDb()
}

export async function getCachedIconRow(
  id: string,
): Promise<CachedIconRow | undefined> {
  const db = await getDb()
  return db.get('iconCache', id)
}

export async function putCachedIconRow(row: CachedIconRow): Promise<void> {
  const db = await getDb()
  await db.put('iconCache', row)
}

export async function getCachedIconPngRow(
  key: string,
): Promise<CachedIconPngRow | undefined> {
  const rows = await getCachedIconPngRows([key])
  return rows[0]
}

export async function getCachedIconPngRows(
  keys: string[],
): Promise<CachedIconPngRow[]> {
  const unique = [...new Set(keys.filter((key) => key.length > 0))]
  if (unique.length === 0) return []
  const db = await getDb()
  const tx = db.transaction('iconPngCache', 'readonly')
  const rows = await Promise.all(unique.map((key) => tx.store.get(key)))
  await tx.done
  return rows.filter((row): row is CachedIconPngRow => Boolean(row?.png))
}

export async function putCachedIconPngRow(row: CachedIconPngRow): Promise<void> {
  const db = await getDb()
  await db.put('iconPngCache', row)
}

/** Drop baked icon rows whose key the predicate selects (one transaction). */
export async function deleteCachedIconPngRowsWhere(
  shouldDelete: (key: string) => boolean,
): Promise<number> {
  const db = await getDb()
  const tx = db.transaction('iconPngCache', 'readwrite')
  const keys = await tx.store.getAllKeys()
  let removed = 0
  for (const key of keys) {
    if (typeof key === 'string' && shouldDelete(key)) {
      await tx.store.delete(key)
      removed += 1
    }
  }
  await tx.done
  return removed
}

async function treeIfReady(
  extras = false,
): Promise<import('./durableStore/tree.ts').DurableTree | null> {
  const { durableTreeIfReady } = await import('./durableStore/runtime.ts')
  return durableTreeIfReady(extras)
}

async function requireAppsTree(): Promise<
  import('./durableStore/tree.ts').DurableTree
> {
  const { requireTree } = await import('./durableStore/runtime.ts')
  return requireTree()
}

export async function listUserSkinRecords(): Promise<UserSkinRecord[]> {
  const tree = await treeIfReady(true)
  if (tree) return tree.listSkins()
  const db = await getDb()
  const all = await db.getAllFromIndex('skins', 'by-updated')
  return all.reverse()
}

export async function getUserSkinRecord(
  id: string,
): Promise<UserSkinRecord | undefined> {
  const tree = await treeIfReady(true)
  if (tree) return tree.getSkin(id)
  const db = await getDb()
  return db.get('skins', id)
}

export async function putUserSkinRecord(record: UserSkinRecord): Promise<void> {
  const tree = await treeIfReady(true)
  if (tree) {
    await tree.putSkin(record)
    return
  }
  const db = await getDb()
  await db.put('skins', record)
}

export async function deleteUserSkinRecord(id: string): Promise<void> {
  const tree = await treeIfReady(true)
  if (tree) {
    await tree.deleteSkin(id)
    return
  }
  const db = await getDb()
  await db.delete('skins', id)
}

/** One-time removal of retired mascot records from the durable tree. */
export async function purgeRetiredMascotRecords(): Promise<void> {
  const tree = await treeIfReady(true)
  if (tree) await tree.removeRetiredMascotDir()
}

let restorePointPeelScheduled = false
let restorePointPeelTimer: ReturnType<typeof setTimeout> | null = null

export function resetRestorePointPeelForTests(): void {
  restorePointPeelScheduled = false
  if (restorePointPeelTimer != null) {
    clearTimeout(restorePointPeelTimer)
    restorePointPeelTimer = null
  }
}

function runEmbeddedRestorePointPeel(): void {
  runWhenHostIdle(() => {
    void peelEmbeddedRestorePointsOnce()
  }, 'peel_restore_points')
}

/** Cold start ≥20s, or first library detail — whichever comes first (once). */
export function ensurePeelRestorePoints(): void {
  if (restorePointPeelScheduled) return
  restorePointPeelScheduled = true
  if (restorePointPeelTimer != null) {
    clearTimeout(restorePointPeelTimer)
    restorePointPeelTimer = null
  }
  runEmbeddedRestorePointPeel()
}

function scheduleEmbeddedRestorePointPeel(): void {
  if (restorePointPeelScheduled) return
  if (restorePointPeelTimer != null) return
  restorePointPeelTimer = setTimeout(() => {
    restorePointPeelTimer = null
    ensurePeelRestorePoints()
  }, 20_000)
}

export function planAppStorageReplace(
  current: Record<string, string>,
  target: Record<string, string>,
): { sets: { key: string; value: string }[]; removes: string[] } {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(target)) {
    if (typeof value === 'string') next[key] = value
  }
  const sets: { key: string; value: string }[] = []
  for (const [key, value] of Object.entries(next)) {
    if (current[key] !== value) sets.push({ key, value })
  }
  const removes = Object.keys(current).filter((key) => !(key in next))
  return { sets, removes }
}

async function peelEmbeddedRestorePointsFromIdb(): Promise<{ peeled: number }> {
  const db = await getDb()
  if (!db.objectStoreNames.contains('appRestorePoints')) return { peeled: 0 }
  const all = await db.getAllFromIndex('apps', 'by-updated')
  const pending = all.filter((app) => app.restorePoint)
  let peeled = 0
  for (let i = 0; i < pending.length; i += RESTORE_POINT_PEEL_BATCH) {
    const chunk = pending.slice(i, i + RESTORE_POINT_PEEL_BATCH)
    const tx = db.transaction(['apps', 'appRestorePoints'], 'readwrite')
    const appsStore = tx.objectStore('apps')
    const pointsStore = tx.objectStore('appRestorePoints')
    for (const snapshot of chunk) {
      const live = (await appsStore.get(snapshot.id)) as PocketApp | undefined
      const taken = takeEmbeddedRestorePoint(live)
      if (!taken) continue
      await appsStore.put(taken.row)
      await pointsStore.put({ appId: snapshot.id, point: taken.point })
      peeled += 1
    }
    await tx.done
    if (i + RESTORE_POINT_PEEL_BATCH < pending.length) {
      await yieldListPeel()
    }
  }
  return { peeled }
}

export async function peelEmbeddedRestorePointsOnce(): Promise<{ peeled: number }> {
  const tree = await treeIfReady()
  if (tree) {
    const { peeled } = await tree.peelLegacyRestorePoints({
      batch: RESTORE_POINT_PEEL_BATCH,
    })
    await tree.backfillConversationMeta({ batch: RESTORE_POINT_PEEL_BATCH })
    return { peeled }
  }
  return peelEmbeddedRestorePointsFromIdb()
}

export async function listApps(): Promise<PocketApp[]> {
  const tree = await requireAppsTree()
  scheduleEmbeddedRestorePointPeel()
  const { rewriteLoadedOfficialApp } = await import('./officialAppIds.ts')
  const { retirePageStudioApp } = await import('./studio/retirePageStudio.ts')
  const byId = new Map<string, PocketApp>()
  for (const app of await tree.listApps()) {
    const next = retirePageStudioApp(rewriteLoadedOfficialApp(app))
    const prev = byId.get(next.id)
    if (!prev || app.id === next.id) byId.set(next.id, next)
  }
  return [...byId.values()]
}

export async function getApp(
  id: string,
  opts?: { restorePoint?: boolean },
): Promise<PocketApp | undefined> {
  const tree = await requireAppsTree()
  const { officialAppIdLookup, rewriteLoadedOfficialApp } = await import(
    './officialAppIds.ts'
  )
  for (const candidate of officialAppIdLookup(id)) {
    const got = await tree.getApp(candidate, opts)
    if (!got) continue
    const rewritten = rewriteLoadedOfficialApp(got)
    const { retirePageStudioApp } = await import('./studio/retirePageStudio.ts')
    const retired = retirePageStudioApp(rewritten)
    const compacted = compactAppAssetKitFiles(retired)
    if (
      compacted !== rewritten ||
      compacted.files !== rewritten.files ||
      compacted.presetId !== rewritten.presetId ||
      compacted.studioHarnessId !== rewritten.studioHarnessId
    ) {
      await tree.putApp(compacted)
    }
    return hydrateLocalReferences(compacted)
  }
  return undefined
}

export async function hydrateListedApp(
  app: PocketApp,
): Promise<PocketApp | undefined> {
  return resolveHydratedApp(app, await getApp(app.id))
}

export async function readAppFile(
  appId: string,
  path: string,
): Promise<string | null> {
  const tree = await requireAppsTree()
  return tree.readAppFile(appId, path)
}

export async function writeAppFiles(
  appId: string,
  files: Record<string, string>,
): Promise<void> {
  if (!appId) return
  const tree = await requireAppsTree()
  await tree.writeAppFiles(appId, files)
}

export async function releaseCachedFileBodies(
  appId: string,
  keepPaths: Iterable<string>,
): Promise<void> {
  if (!appId) return
  const tree = await requireAppsTree()
  tree.releaseCachedFileBodies(appId, keepPaths)
}

export async function reloadAppFiles(
  appId: string,
): Promise<Record<string, string>> {
  const tree = await requireAppsTree()
  return tree.reloadAppFiles(appId)
}

/** Same name rule as `putApp`; the returned app carries the stored name. */
export async function putAppPreserveDiskFiles(app: PocketApp): Promise<PocketApp> {
  const { rewriteLoadedOfficialApp } = await import('./officialAppIds.ts')
  const rewritten = compactAppAssetKitFiles(rewriteLoadedOfficialApp(app))
  const tree = await requireAppsTree()
  const prev =
    (await tree.getApp(rewritten.id)) ?? (await tree.getApp(app.id))
  const next = mergeListStubWrite(prev, { ...app, ...rewritten, files: {} })
  const stored = await tree.putApp({ ...next, files: {} })
  return stored.name === app.name ? app : { ...app, name: stored.name }
}

/**
 * Persist an app. The stored name can differ from `app.name` when another
 * visible app already holds it (「记账」→「记账 2」); use the returned app, not
 * the input, wherever the name is shown or kept in state afterwards.
 */
export async function putApp(app: PocketApp): Promise<PocketApp> {
  const { rewriteLoadedOfficialApp } = await import('./officialAppIds.ts')
  const rewritten = compactAppAssetKitFiles(rewriteLoadedOfficialApp(app))
  const tree = await requireAppsTree()
  // Read via the tree only — `getApp()` may compact+putApp and re-enter this
  // path under a busy persist chain (create e2e flush / idea paint).
  const prev =
    (await tree.getApp(rewritten.id)) ?? (await tree.getApp(app.id))
  const merged = mergeListStubWrite(prev, { ...app, ...rewritten })
  const stored = await tree.putApp(merged)
  const next = stored.name === merged.name ? merged : { ...merged, name: stored.name }
  try {
    const { keyboardDocumentSourceChanged, refreshClaimedKeyboardSnapshot } =
      await import('./speech/acceptKeyboard.ts')
    if (keyboardDocumentSourceChanged(prev, next)) {
      refreshClaimedKeyboardSnapshot(next)
    }
  } catch {
    // IME host missing or snapshot refresh failed — persist already succeeded.
  }
  return next
}

/** Bump lastOpenedAt / openCount without rewriting files or chat. */
export async function touchAppOpen(
  appId: string,
  at?: number,
): Promise<void> {
  if (!appId) return
  const tree = await requireAppsTree()
  await tree.touchAppOpen(appId, at)
}

export async function getPlayPackage(appId: string): Promise<ArrayBuffer | undefined> {
  return (await requireAppsTree()).getPlayPackage(appId)
}

export async function putPlayPackage(appId: string, pplay: ArrayBuffer): Promise<void> {
  await (await requireAppsTree()).putPlayPackage(appId, pplay)
}

export async function deletePlayPackage(appId: string): Promise<void> {
  await (await requireAppsTree()).deletePlayPackage(appId)
}

export async function getVoxelPackage(appId: string): Promise<ArrayBuffer | undefined> {
  return (await requireAppsTree()).getVoxelPackage(appId)
}

export async function putVoxelPackage(appId: string, pvox: ArrayBuffer): Promise<void> {
  await (await requireAppsTree()).putVoxelPackage(appId, pvox)
}

export async function deleteVoxelPackage(appId: string): Promise<void> {
  await (await requireAppsTree()).deleteVoxelPackage(appId)
}

export async function deleteApp(id: string): Promise<void> {
  const tree = await requireAppsTree()
  await tree.deleteApp(id)
  await (await import('./runtime/privateDocument.ts')).deletePrivateDocuments(id)
  await tree.applyAppStorageMutation(id, { method: 'clear' })
  await tree.deletePlayPackage(id)
  await tree.deleteVoxelPackage(id)
  await tree.deleteGrant(`agent:${id}`).catch(() => {})
  await clearRemindersForApp(id)
  await clearAlertsForApp(id)
  // Run every revoke even if one fails, then surface all failures together:
  // a half-deleted app must not look deleted.
  const failures: string[] = []
  try {
    const { revokeAppAccessGrantsForTarget } = await import(
      './appAccess/store.ts'
    )
    await revokeAppAccessGrantsForTarget(id)
  } catch (err) {
    failures.push(`appAccess: ${err instanceof Error ? err.message : String(err)}`)
  }
  try {
    const { revokeHostGrantsForPrincipal } = await import(
      './capability/hostGrants.ts'
    )
    await revokeHostGrantsForPrincipal(`app:${id}`)
  } catch (err) {
    failures.push(`hostGrants: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (failures.length) {
    throw new Error(`deleteApp ${id}: grant cleanup failed (${failures.join('; ')})`)
  }
}

export async function clearAllApps(): Promise<void> {
  const tree = await requireAppsTree()
  await tree.clearAllWorks()
  await (await import('./runtime/privateDocument.ts')).deletePrivateDocuments(null)
  try {
    const db = await getDb()
    await db.clear('apps')
    await db.clear('appStorage')
    await db.clear('reminders')
    if (db.objectStoreNames.contains('alerts')) {
      await db.clear('alerts')
    }
    if (db.objectStoreNames.contains('skins')) {
      await db.clear('skins')
    }
    if (db.objectStoreNames.contains('playPackages')) {
      await db.clear('playPackages')
    }
    if (db.objectStoreNames.contains('voxelPackages')) {
      await db.clear('voxelPackages')
    }
    if (db.objectStoreNames.contains('chatSessions')) {
      await db.clear('chatSessions')
    }
    if (db.objectStoreNames.contains('harnessRules')) {
      await db.clear('harnessRules')
    }
    if (db.objectStoreNames.contains('appAccessGrants')) {
      await db.clear('appAccessGrants')
    }
    if (db.objectStoreNames.contains('llmTraces')) {
      await db.clear('llmTraces')
    }
  } catch (err) {
    if (tree) return
    throw err
  }
}

async function notifyTree() {
  const { durableNotifyIfReady } = await import('./durableStore/runtime.ts')
  return durableNotifyIfReady()
}

export async function putReminder(record: StoredReminder): Promise<void> {
  const tree = await notifyTree()
  if (tree) {
    await tree.putReminder(record)
    return
  }
  const db = await getDb()
  await db.put('reminders', record)
}

export async function deleteReminder(id: string): Promise<void> {
  const tree = await notifyTree()
  if (tree) {
    await tree.deleteReminder(id)
    return
  }
  const db = await getDb()
  await db.delete('reminders', id)
}

export async function listRemindersForApp(appId: string): Promise<StoredReminder[]> {
  const tree = await notifyTree()
  if (tree) {
    return (await tree.listReminders())
      .filter((row) => row.appId === appId)
      .sort((a, b) => a.fireAt - b.fireAt)
  }
  const db = await getDb()
  const rows = await db.getAllFromIndex('reminders', 'by-app', appId)
  return rows.sort((a, b) => a.fireAt - b.fireAt)
}

export async function listAllReminders(): Promise<StoredReminder[]> {
  const tree = await notifyTree()
  if (tree) {
    return (await tree.listReminders()).sort((a, b) => a.fireAt - b.fireAt)
  }
  const db = await getDb()
  const rows = await db.getAll('reminders')
  return rows.sort((a, b) => a.fireAt - b.fireAt)
}

export async function clearRemindersForApp(appId: string): Promise<void> {
  const tree = await notifyTree()
  if (tree) {
    for (const row of await tree.listReminders()) {
      if (row.appId === appId) await tree.deleteReminder(row.id)
    }
    return
  }
  const db = await getDb()
  const tx = db.transaction('reminders', 'readwrite')
  const rows = await tx.store.index('by-app').getAll(appId)
  for (const row of rows) {
    await tx.store.delete(row.id)
  }
  await tx.done
}

export async function putAlert(record: StoredAlert): Promise<void> {
  const tree = await notifyTree()
  if (tree) {
    await tree.putAlert(record)
    return
  }
  const db = await getDb()
  await db.put('alerts', record)
}

export async function deleteAlert(id: string): Promise<void> {
  const tree = await notifyTree()
  if (tree) {
    await tree.deleteAlert(id)
    return
  }
  const db = await getDb()
  await db.delete('alerts', id)
}

export async function listAlertsForApp(appId: string): Promise<StoredAlert[]> {
  const tree = await notifyTree()
  if (tree) {
    return (await tree.listAlerts())
      .filter((row) => row.appId === appId)
      .sort((a, b) => a.fireAt - b.fireAt)
  }
  const db = await getDb()
  const rows = await db.getAllFromIndex('alerts', 'by-app', appId)
  return rows.sort((a, b) => a.fireAt - b.fireAt)
}

export async function listAllAlerts(): Promise<StoredAlert[]> {
  const tree = await notifyTree()
  if (tree) {
    return (await tree.listAlerts()).sort((a, b) => a.fireAt - b.fireAt)
  }
  const db = await getDb()
  const rows = await db.getAll('alerts')
  return rows.sort((a, b) => a.fireAt - b.fireAt)
}

export async function clearAlertsForApp(appId: string): Promise<void> {
  const tree = await notifyTree()
  if (tree) {
    for (const row of await tree.listAlerts()) {
      if (row.appId === appId) await tree.deleteAlert(row.id)
    }
    return
  }
  const db = await getDb()
  const tx = db.transaction('alerts', 'readwrite')
  const rows = await tx.store.index('by-app').getAll(appId)
  for (const row of rows) {
    await tx.store.delete(row.id)
  }
  await tx.done
}

async function rawAppStorageSnapshot(
  appId: string,
): Promise<Record<string, string>> {
  const tree = await treeIfReady()
  if (tree) return tree.getAppStorageSnapshot(appId)
  const db = await getDb()
  const rows = await db.getAllFromIndex('appStorage', 'by-app', appId)
  const out: Record<string, string> = {}
  for (const row of rows) {
    out[row.key] = row.value
  }
  return out
}

/** Snapshot of an app's sandbox localStorage (key → value). */
export async function getAppStorageSnapshot(
  appId: string,
): Promise<Record<string, string>> {
  const { officialAppIdLookup, rewriteLightAppStorageMap } = await import(
    './officialAppIds.ts'
  )
  const merged: Record<string, string> = {}
  for (const candidate of officialAppIdLookup(appId)) {
    Object.assign(merged, await rawAppStorageSnapshot(candidate))
  }
  return rewriteLightAppStorageMap(merged) || {}
}

export type AppStorageMutation =
  | { method: 'setItem'; key: string; value: string }
  | { method: 'removeItem'; key: string }
  | { method: 'clear' }

export async function applyAppStorageMutation(
  appId: string,
  mutation: AppStorageMutation,
): Promise<void> {
  const { rewriteLightAppStorageKey } = await import('./officialAppIds.ts')
  const next =
    mutation.method === 'clear'
      ? mutation
      : { ...mutation, key: rewriteLightAppStorageKey(mutation.key) }
  if (next.method === 'setItem') assertAppStorageValue(next.value)
  const tree = await treeIfReady()
  if (tree) {
    await tree.applyAppStorageMutation(appId, next)
    return
  }
  const db = await getDb()
  const tx = db.transaction('appStorage', 'readwrite')
  if (next.method === 'clear') {
    const rows = await tx.store.index('by-app').getAll(appId)
    for (const row of rows) {
      await tx.store.delete(row.id)
    }
    await tx.done
    return
  }
  const rowId = storageRowKey(appId, next.key)
  if (next.method === 'removeItem') {
    await tx.store.delete(rowId)
  } else {
    await tx.store.put({
      id: rowId,
      appId,
      key: next.key,
      value: next.value,
    })
  }
  await tx.done
}

export async function clearAppStorage(appId: string): Promise<void> {
  await (await import('./runtime/privateDocument.ts')).deletePrivateDocuments(appId)
  await applyAppStorageMutation(appId, { method: 'clear' })
}

export async function getAppVersionStore(
  appId: string,
): Promise<import('./appVersions.ts').AppVersionStore | null> {
  const tree = await treeIfReady()
  return tree ? tree.appVersionStore(appId) : null
}

/** Replace sandbox storage without a clear-first wipe. */
export async function replaceAppStorage(
  appId: string,
  storage: Record<string, string>,
): Promise<void> {
  for (const value of Object.values(storage)) {
    if (typeof value === 'string') assertAppStorageValue(value)
  }
  const tree = await treeIfReady()
  if (tree) {
    await tree.replaceAppStorage(appId, storage)
    return
  }
  const current = await getAppStorageSnapshot(appId)
  const { sets, removes } = planAppStorageReplace(current, storage)
  const db = await getDb()
  const tx = db.transaction('appStorage', 'readwrite')
  for (const { key, value } of sets) {
    await tx.store.put({
      id: storageRowKey(appId, key),
      appId,
      key,
      value,
    })
  }
  for (const key of removes) {
    await tx.store.delete(storageRowKey(appId, key))
  }
  await tx.done
}

export function createEmptyApp(name = t('errors.db.unnamedApp')): PocketApp {
  return buildEmptyApp({
    name,
    hint: t('errors.db.emptyAppHint'),
  })
}
