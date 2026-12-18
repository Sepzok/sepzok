import { openDB, type IDBPDatabase } from 'idb'
import { parseConstraintPack } from './parse.ts'
import type { ConstraintPack } from './types.ts'

const DB_NAME = 'sepzok-agent-constraints'
const DB_VERSION = 1
const STORE = 'packs'

type PackRow = {
  id: string
  packVersion: string
  sha256: string
  raw: string
  updatedAt: string
}

let dbPromise: Promise<IDBPDatabase> | null = null

function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' })
        }
      },
    })
  }
  return dbPromise
}

const REMOTE_ID = 'remote'

export async function saveRemoteConstraintPack(
  raw: string,
  sha256: string,
): Promise<ConstraintPack> {
  const pack = parseConstraintPack(raw)
  const db = await getDb()
  const row: PackRow = {
    id: REMOTE_ID,
    packVersion: pack.packVersion,
    sha256,
    raw,
    updatedAt: new Date().toISOString(),
  }
  await db.put(STORE, row)
  return pack
}

export async function loadRemoteConstraintPack(): Promise<{
  pack: ConstraintPack
  sha256: string
} | null> {
  try {
    const db = await getDb()
    const row = (await db.get(STORE, REMOTE_ID)) as PackRow | undefined
    if (!row?.raw) return null
    return {
      pack: parseConstraintPack(row.raw),
      sha256: row.sha256,
    }
  } catch {
    return null
  }
}

export async function clearRemoteConstraintPack(): Promise<void> {
  try {
    const db = await getDb()
    await db.delete(STORE, REMOTE_ID)
  } catch {
    /* ignore */
  }
}
