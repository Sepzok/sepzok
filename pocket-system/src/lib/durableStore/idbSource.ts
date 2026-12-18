import { getPocketDb } from '../db.ts'
import type { AppsMigrateSource } from './migrate.ts'
import type { ExtrasSnapshot, LibraryChrome } from './types.ts'
import { hostStorageGet } from '../hostStorage.ts'

const storageRowKey = (appId: string, key: string) => `${appId}\x1f${key}`

export function createIdbAppsSource(): AppsMigrateSource {
  return {
    async listAppIds() {
      const db = await getPocketDb()
      return (await db.getAllKeys('apps')) as string[]
    },
    async getApp(id) {
      const db = await getPocketDb()
      const app = await db.get('apps', id)
      if (!app) return undefined
      if (app.restorePoint) return app
      if (!db.objectStoreNames.contains('appRestorePoints')) return app
      const row = await db.get('appRestorePoints', id)
      if (!row?.point) return app
      return {
        ...app,
        restorePoint: row.point,
        restorePointAt: row.point.createdAt,
      }
    },
    async getAppStorageSnapshot(appId) {
      const db = await getPocketDb()
      const rows = await db.getAllFromIndex('appStorage', 'by-app', appId)
      const out: Record<string, string> = {}
      for (const row of rows) out[row.key] = row.value
      return out
    },
    async getPlayPackage(appId) {
      const db = await getPocketDb()
      if (!db.objectStoreNames.contains('playPackages')) return undefined
      return db.get('playPackages', appId)
    },
    async getVoxelPackage(appId) {
      const db = await getPocketDb()
      if (!db.objectStoreNames.contains('voxelPackages')) return undefined
      return db.get('voxelPackages', appId)
    },
  }
}

export async function readIdbExtras(): Promise<ExtrasSnapshot> {
  const db = await getPocketDb()
  const { listScenesFromIdb } = await import('../scene/sceneDb.ts')
  let library: LibraryChrome = {}
  try {
    library = {
      categories: JSON.parse(hostStorageGet('sepzok.appCategories.v1') || '[]'),
      recentAppIds: JSON.parse(hostStorageGet('sepzok.recentAppIds.v1') || '[]'),
      lastSession: hostStorageGet('sepzok.lastSession.v2'),
    }
    const { loadIconOrder } = await import('../library/iconOrder.ts')
    const iconOrder = loadIconOrder()
    if (iconOrder.length) library.iconOrder = iconOrder
    const { listFavoriteAppIds } = await import('../library/favoriteApps.ts')
    const favoriteAppIds = listFavoriteAppIds()
    if (favoriteAppIds.length) library.favoriteAppIds = favoriteAppIds
    const { loadHomeBrowseMode } = await import('../library/homeBrowseMode.ts')
    library.homeBrowseMode = loadHomeBrowseMode()
    const { loadHomeScope } = await import('../library/homeScope.ts')
    library.homeScope = loadHomeScope()
  } catch {
    library = {}
  }
  return {
    scenes: await listScenesFromIdb(),
    skins: db.objectStoreNames.contains('skins') ? await db.getAll('skins') : [],
    sessions: db.objectStoreNames.contains('chatSessions')
      ? await db.getAll('chatSessions')
      : [],
    rules: db.objectStoreNames.contains('harnessRules')
      ? await db.getAll('harnessRules')
      : [],
    grants: db.objectStoreNames.contains('appAccessGrants')
      ? await db.getAll('appAccessGrants')
      : [],
    llmTraces: db.objectStoreNames.contains('llmTraces')
      ? await db.getAll('llmTraces')
      : [],
    library,
  }
}

export async function readIdbNotify(): Promise<
  import('./types.ts').DurableNotifySnapshot
> {
  const db = await getPocketDb()
  return {
    reminders: db.objectStoreNames.contains('reminders')
      ? await db.getAll('reminders')
      : [],
    alerts: db.objectStoreNames.contains('alerts')
      ? await db.getAll('alerts')
      : [],
  }
}

export { storageRowKey }
