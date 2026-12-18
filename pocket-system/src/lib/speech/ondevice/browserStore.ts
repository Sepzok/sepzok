import {
  SPEECH_ENGINE_WASM_SHA256,
  SPEECH_ENGINE_WASM_VERSION,
} from '../speechBridge.generated.ts'
import type { SpeechFileMap } from '../speechBridge.generated.ts'

const DB_NAME = 'sepzok-speech-ondevice'
const DB_VERSION = 1
const PACK_STORE = 'packs'
const ENGINE_STORE = 'engine'
const ENGINE_KEY = 'wasm'

export type StoredSpeechPack = {
  id: string
  sha256: string
  files: Record<string, ArrayBuffer>
}

export type StoredSpeechEngine = {
  sha256: string
  version: string
  wasm: ArrayBuffer
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(PACK_STORE)) db.createObjectStore(PACK_STORE)
      if (!db.objectStoreNames.contains(ENGINE_STORE)) db.createObjectStore(ENGINE_STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('indexedDB open failed'))
  })
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('indexedDB request failed'))
  })
}

export async function listStoredSpeechPackIds(): Promise<string[]> {
  const db = await openDb()
  try {
    const ids = await reqToPromise(db.transaction(PACK_STORE).objectStore(PACK_STORE).getAllKeys())
    return ids.filter((id): id is string => typeof id === 'string')
  } finally {
    db.close()
  }
}

export async function readStoredSpeechPack(id: string): Promise<StoredSpeechPack | null> {
  const db = await openDb()
  try {
    const row = await reqToPromise(
      db.transaction(PACK_STORE).objectStore(PACK_STORE).get(id),
    )
    if (!row || typeof row !== 'object') return null
    return row as StoredSpeechPack
  } finally {
    db.close()
  }
}

export async function writeStoredSpeechPack(pack: StoredSpeechPack): Promise<void> {
  const db = await openDb()
  try {
    await reqToPromise(db.transaction(PACK_STORE, 'readwrite').objectStore(PACK_STORE).put(pack, pack.id))
  } finally {
    db.close()
  }
}

export async function deleteStoredSpeechPack(id: string): Promise<void> {
  const db = await openDb()
  try {
    await reqToPromise(db.transaction(PACK_STORE, 'readwrite').objectStore(PACK_STORE).delete(id))
  } finally {
    db.close()
  }
}

export async function readStoredSpeechEngine(): Promise<StoredSpeechEngine | null> {
  const db = await openDb()
  try {
    const row = await reqToPromise(
      db.transaction(ENGINE_STORE).objectStore(ENGINE_STORE).get(ENGINE_KEY),
    )
    if (!row || typeof row !== 'object') return null
    const engine = row as StoredSpeechEngine
    if (engine.sha256 !== SPEECH_ENGINE_WASM_SHA256) return null
    if (engine.version !== SPEECH_ENGINE_WASM_VERSION) return null
    return engine
  } finally {
    db.close()
  }
}

export async function writeStoredSpeechEngine(engine: StoredSpeechEngine): Promise<void> {
  const db = await openDb()
  try {
    await reqToPromise(
      db.transaction(ENGINE_STORE, 'readwrite').objectStore(ENGINE_STORE).put(engine, ENGINE_KEY),
    )
  } finally {
    db.close()
  }
}

export async function deleteStoredSpeechEngine(): Promise<void> {
  const db = await openDb()
  try {
    await reqToPromise(
      db.transaction(ENGINE_STORE, 'readwrite').objectStore(ENGINE_STORE).delete(ENGINE_KEY),
    )
  } finally {
    db.close()
  }
}

export function storedPackToFileMap(pack: StoredSpeechPack): SpeechFileMap {
  const files: SpeechFileMap = {}
  for (const [path, buf] of Object.entries(pack.files)) {
    files[path] = new Uint8Array(buf)
  }
  return files
}
