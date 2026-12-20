import { openDB, type DBSchema, type IDBPTransaction } from 'idb'
import { assertSafeRelPath, joinRel, parentRel } from './paths.ts'
import type { Vfs } from './vfs.ts'

// Moving a restored application only changes paths, never copies attachment bytes.
type Entry = { parent: string; file: number | null }
interface CommunityFiles extends DBSchema {
  paths: { key: string; value: Entry; indexes: { byParent: string } }
  contents: { key: number; value: Uint8Array }
}
const stores = ['paths', 'contents'] as const
type Tx<Mode extends IDBTransactionMode = 'readwrite'> = IDBPTransaction<CommunityFiles, typeof stores, Mode>
const decode = new TextDecoder()

async function readFile(tx: Tx<'readonly' | 'readwrite'>, entry: Entry) {
  if (entry.file === null) throw new Error('Expected a file')
  const data = await tx.objectStore('contents').get(entry.file)
  if (data === undefined) throw new Error('Missing file contents')
  return data
}

async function ensureDirectory(tx: Tx, path: string | null) {
  const paths = tx.objectStore('paths')
  for (let dir = path; dir; dir = parentRel(dir)) {
    const entry = await paths.get(dir)
    if (entry?.file === null) break
    if (entry) throw new Error('A file occupies this directory')
    await paths.put({ parent: parentRel(dir) ?? '', file: null }, dir)
  }
}

// Slash is immediately before '0'. The half-open range excludes sibling paths
// even if they share a prefix or a child name starts with the last Unicode unit.
function descendants(dir: string) {
  return IDBKeyRange.bound(dir + '/', dir + '0', false, true)
}

async function removeTree(tx: Tx, path: string, entry: Entry) {
  const paths = tx.objectStore('paths')
  const contents = tx.objectStore('contents')
  if (entry.file === null) {
    const range = descendants(path)
    for (const child of await paths.getAll(range)) {
      if (child.file !== null) await contents.delete(child.file)
    }
    await paths.delete(range)
  } else {
    await contents.delete(entry.file)
  }
  await paths.delete(path)
}

/** Static community build. IndexedDB isolates the workspace by browser origin. */
export async function openIndexedDbVfs(): Promise<Vfs> {
  const db = await openDB<CommunityFiles>('sepzok.community.files', 1, {
    upgrade(database) {
      database.createObjectStore('paths').createIndex('byParent', 'parent')
      database.createObjectStore('contents', { autoIncrement: true })
    },
    blocking() { db.close() },
  })

  async function transact<Mode extends 'readonly' | 'readwrite', T>(
    mode: Mode, work: (tx: Tx<Mode>) => Promise<T>,
  ): Promise<T> {
    const tx = db.transaction(stores, mode)
    try {
      const result = await work(tx)
      await tx.done
      return result
    } catch (error) {
      // A request failure may already have aborted the transaction. Preserve
      // the original error, including quota failures raised at commit time.
      try { tx.abort() } catch { /* already finished */ }
      await tx.done.catch(() => {})
      throw error
    }
  }

  async function move(from: string, to: string, expected?: string | null) {
    const src = assertSafeRelPath(from)
    const dest = assertSafeRelPath(to)
    if (src === dest || dest.startsWith(src + '/') || src.startsWith(dest + '/')) {
      throw new Error('Overlapping paths')
    }
    return transact('readwrite', async tx => {
      const paths = tx.objectStore('paths')
      const target = await paths.get(dest)
      // IndexedDB serializes readwrite transactions across connections. Read
      // the old head and publish its replacement in this same transaction.
      if (expected !== undefined) {
        const current = target ? decode.decode(await readFile(tx, target)) : null
        if (current !== expected) return false
      }
      const entry = await paths.get(src)
      if (!entry || (expected !== undefined && entry.file === null)) throw new Error('Missing source file')
      await ensureDirectory(tx, parentRel(dest))
      if (target) {
        if ((entry.file === null) !== (target.file === null)) throw new Error('Incompatible paths')
        await removeTree(tx, dest, target)
      }
      await paths.put({ parent: parentRel(dest) ?? '', file: entry.file }, dest)
      await paths.delete(src)
      if (entry.file === null) {
        const range = descendants(src)
        let cursor = await paths.openCursor(range)
        while (cursor) {
          const key = dest + cursor.key.slice(src.length)
          await paths.put({ parent: parentRel(key) ?? '', file: cursor.value.file }, key)
          cursor = await cursor.continue()
        }
        await paths.delete(range)
      }
      return true
    })
  }

  return {
    async readBytes(path) {
      const name = assertSafeRelPath(path)
      return transact('readonly', async tx => {
        const entry = await tx.objectStore('paths').get(name)
        return entry && entry.file !== null ? readFile(tx, entry) : null
      })
    },
    async writeBytes(path, bytes) {
      const name = assertSafeRelPath(path)
      const parent = parentRel(name)
      const data = new Uint8Array(bytes)
      await transact('readwrite', async tx => {
        const paths = tx.objectStore('paths')
        const entry = await paths.get(name)
        if (entry?.file === null) throw new Error('Cannot overwrite directory')
        await ensureDirectory(tx, parent)
        const file = await tx.objectStore('contents').put(data, entry?.file)
        if (!entry) await paths.put({ parent: parent ?? '', file }, name)
      })
    },
    async delete(path) {
      const name = assertSafeRelPath(path)
      await transact('readwrite', async tx => {
        const entry = await tx.objectStore('paths').get(name)
        if (entry?.file === null) throw new Error('Cannot delete directory as file')
        if (entry) await removeTree(tx, name, entry)
      })
    },
    async mkdir(dir) {
      const name = assertSafeRelPath(dir)
      await transact('readwrite', tx => ensureDirectory(tx, name))
    },
    async exists(path) {
      return (await db.getKey('paths', assertSafeRelPath(path))) !== undefined
    },
    async list(dir) {
      const root = dir ? assertSafeRelPath(dir) : ''
      const keys = await db.getAllKeysFromIndex('paths', 'byParent', root)
      return keys.map(k => k.slice(root ? root.length + 1 : 0))
    },
    async rmrf(dir) {
      const name = assertSafeRelPath(dir)
      await transact('readwrite', async tx => {
        const entry = await tx.objectStore('paths').get(name)
        if (entry) await removeTree(tx, name, entry)
      })
    },
    async rename(from, to) {
      const src = assertSafeRelPath(from)
      const dest = assertSafeRelPath(to)
      if (src !== dest) await move(src, dest)
    },
    commitHead: move,
    async listAppMetas(appsDir = 'apps') {
      const root = assertSafeRelPath(appsDir)
      return transact('readonly', async tx => {
        const paths = tx.objectStore('paths')
        const entries = []
        for (const dir of await paths.index('byParent').getAllKeys(root)) {
          const entry = await paths.get(joinRel(dir, 'meta.json'))
          if (!entry || entry.file === null) continue
          const bytes = await readFile(tx, entry)
          try {
            const row = JSON.parse(decode.decode(bytes))
            if (!row || typeof row !== 'object' || Array.isArray(row)) continue
            delete row.files
            delete row.messages
            delete row.restorePoint
            entries.push({ ...row, id: dir.slice(root.length + 1) })
          } catch { /* Invalid metadata is handled by the per-app catalog reader. */ }
        }
        return entries
      })
    },
  }
}
