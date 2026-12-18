import { openDB, type IDBPDatabase } from 'idb'
import { parseAssetKitCatalog } from './parse.ts'
import type { AssetKitCatalog } from './types.ts'

const DB_NAME = 'sepzap-asset-kit'
const DB_VERSION = 1
const CATALOG_STORE = 'catalog'
const MODULE_STORE = 'modules'

type CatalogRow = {
  id: string
  packVersion: string
  sha256: string
  raw: string
  updatedAt: string
}

type ModuleRow = {
  id: string
  sha256: string
  body: string
  updatedAt: string
}

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(CATALOG_STORE)) {
          db.createObjectStore(CATALOG_STORE, { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains(MODULE_STORE)) {
          db.createObjectStore(MODULE_STORE, { keyPath: 'id' })
        }
      },
    })
  }
  return dbPromise
}

const REMOTE_ID = 'remote'

/** Test-only in-memory remote modules (Node has no IndexedDB). */
let testRemoteModules: Record<string, { body: string; sha256: string }> | null =
  null

export function setRemoteModulesForTests(
  modules: Record<string, { body: string; sha256: string }> | null,
): void {
  testRemoteModules = modules
}

export function resetRemoteModulesForTests(): void {
  testRemoteModules = null
}

export async function saveRemoteCatalog(
  raw: string,
  sha256: string,
): Promise<AssetKitCatalog> {
  const catalog = parseAssetKitCatalog(raw)
  const db = await getDb()
  const row: CatalogRow = {
    id: REMOTE_ID,
    packVersion: catalog.packVersion,
    sha256,
    raw,
    updatedAt: new Date().toISOString(),
  }
  await db.put(CATALOG_STORE, row)
  return catalog
}

export async function loadRemoteCatalog(): Promise<{
  catalog: AssetKitCatalog
  sha256: string
} | null> {
  try {
    const db = await getDb()
    const row = (await db.get(CATALOG_STORE, REMOTE_ID)) as
      | CatalogRow
      | undefined
    if (!row?.raw) return null
    return {
      catalog: parseAssetKitCatalog(row.raw),
      sha256: row.sha256,
    }
  } catch {
    return null
  }
}

export async function saveRemoteModule(
  id: string,
  body: string,
  sha256: string,
): Promise<void> {
  const db = await getDb()
  const row: ModuleRow = {
    id,
    sha256: sha256.toLowerCase(),
    body,
    updatedAt: new Date().toISOString(),
  }
  await db.put(MODULE_STORE, row)
}

export async function loadRemoteModule(
  id: string,
): Promise<{ body: string; sha256: string } | null> {
  if (testRemoteModules && testRemoteModules[id]) {
    return { ...testRemoteModules[id]! }
  }
  try {
    const db = await getDb()
    const row = (await db.get(MODULE_STORE, id)) as ModuleRow | undefined
    if (!row?.body) return null
    return { body: row.body, sha256: row.sha256 }
  } catch {
    return null
  }
}

export async function clearRemoteAssetKits(): Promise<void> {
  try {
    const db = await getDb()
    await db.delete(CATALOG_STORE, REMOTE_ID)
    const keys = await db.getAllKeys(MODULE_STORE)
    for (const key of keys) {
      await db.delete(MODULE_STORE, key)
    }
  } catch {
    /* ignore */
  }
}
