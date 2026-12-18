import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { newId } from '../id'
import type { PocketScene, PocketScenePackage } from './types'

interface SceneDB extends DBSchema {
  scenes: {
    key: string
    value: PocketScene
    indexes: { 'by-updated': number; 'by-sceneKey': string }
  }
}

const DB_NAME = 'sepzap-scenes'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<SceneDB>> | null = null

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<SceneDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore('scenes', { keyPath: 'id' })
        store.createIndex('by-updated', 'updatedAt')
        store.createIndex('by-sceneKey', 'sceneKey')
      },
    })
  }
  return dbPromise
}

async function extrasTree() {
  const { durableTreeIfReady } = await import('../durableStore/runtime.ts')
  return durableTreeIfReady(true)
}

export async function listScenesFromIdb(): Promise<PocketScene[]> {
  const db = await getDb()
  const all = await db.getAllFromIndex('scenes', 'by-updated')
  return all.reverse()
}

export async function listScenes(): Promise<PocketScene[]> {
  const tree = await extrasTree()
  if (tree) return tree.listScenes()
  return listScenesFromIdb()
}

export async function getScene(id: string): Promise<PocketScene | undefined> {
  const tree = await extrasTree()
  if (tree) return tree.getScene(id)
  const db = await getDb()
  return db.get('scenes', id)
}

export async function getSceneByKey(
  sceneKey: string,
): Promise<PocketScene | undefined> {
  const tree = await extrasTree()
  if (tree) {
    const all = await tree.listScenes()
    return all.find((s) => s.sceneKey === sceneKey)
  }
  const db = await getDb()
  const rows = await db.getAllFromIndex('scenes', 'by-sceneKey', sceneKey)
  return rows[0]
}

export async function putScene(scene: PocketScene): Promise<void> {
  const tree = await extrasTree()
  if (tree) {
    await tree.putScene(scene)
    return
  }
  const db = await getDb()
  await db.put('scenes', scene)
}

export async function deleteScene(id: string): Promise<void> {
  const tree = await extrasTree()
  if (tree) {
    await tree.deleteScene(id)
    return
  }
  const db = await getDb()
  await db.delete('scenes', id)
}

export async function clearAllScenes(): Promise<void> {
  const db = await getDb()
  await db.clear('scenes')
}

export function sceneToPackage(scene: PocketScene): PocketScenePackage {
  return {
    format: 'sepzap-scene',
    version: 1,
    exportedAt: new Date().toISOString(),
    scene: {
      name: scene.name,
      description: scene.description,
      sceneKey: scene.sceneKey,
      kind: scene.kind,
      skinId: scene.skinId,
      homeAppId: scene.homeAppId,
      homePresetId: scene.homePresetId,
      depends: scene.depends,
      slots: scene.slots,
      chrome: scene.chrome,
      wires: scene.wires,
      policy: scene.policy,
    },
  }
}

export function packageToScene(
  pkg: PocketScenePackage,
  assignNewId = true,
): PocketScene {
  if (pkg.format !== 'sepzap-scene' || pkg.version !== 1 || !pkg.scene) {
    throw new Error('不是有效的 sepzap-scene v1')
  }
  const now = Date.now()
  return {
    id: assignNewId ? newId('scene') : pkg.scene.id || newId('scene'),
    name: pkg.scene.name,
    description: pkg.scene.description || '',
    sceneKey: pkg.scene.sceneKey,
    kind: pkg.scene.kind,
    skinId: pkg.scene.skinId,
    homeAppId: pkg.scene.homeAppId,
    homePresetId: pkg.scene.homePresetId,
    depends: pkg.scene.depends || [],
    slots: pkg.scene.slots || [],
    chrome: pkg.scene.chrome,
    wires: pkg.scene.wires || [],
    policy: pkg.scene.policy,
    createdAt: now,
    updatedAt: now,
  }
}

export function validateSceneWires(scene: PocketScene): void {
  const seen = new Set<string>()
  for (const w of scene.wires) {
    const key = `${w.from.packageKey}\0${w.from.portId}`
    if (seen.has(key)) {
      throw new Error(
        `同一 output 多条 wire：${w.from.packageKey}/${w.from.portId}`,
      )
    }
    seen.add(key)
  }
}
