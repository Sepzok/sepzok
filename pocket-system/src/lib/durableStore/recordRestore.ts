import type { PocketApp } from '../../types.ts'
import type { DurableTree } from './tree.ts'
import { readText, ensureDir } from './vfs.ts'
import { joinRel } from './paths.ts'

const folder = 'record-restores'
type Journal = {
  id: string
  restoreId: string
  prior: PocketApp | null
  storage: Record<string, string>
}
function path(id: string) {
  if (!id || /[\\/]/.test(id)) throw Error('应用编号无效')
  return joinRel(folder, id, 'db/meta.json')
}
// Browser locks are released if a window exits. The disk CAS also arbitrates
// between independent runtime instances and survives process termination.
async function lease(id: string): Promise<() => void> {
  if (typeof navigator === 'undefined' || !navigator.locks) return () => {}
  return new Promise((resolve, reject) => {
    navigator.locks
      .request('sepzok:restore:' + id, { ifAvailable: true }, (lock) => {
        if (!lock) {
          reject(Error('此应用正在恢复'))
          return
        }
        return new Promise<void>((release) => resolve(release))
      })
      .catch(reject)
  })
}
async function requireOwner(tree: DurableTree, entry: Journal) {
  const text = await readText(tree.vfs, path(entry.id))
  if (!text || JSON.parse(text).restoreId !== entry.restoreId) throw Error('恢复任务已结束')
}
async function complete(tree: DurableTree, entry: Journal) {
  await requireOwner(tree, entry)
  const { id, restoreId, prior, storage } = entry
  const head = await readText(tree.vfs, joinRel('apps', id, 'db/meta.json'))
  const committed = head !== null && JSON.parse(head).restoreId === restoreId
  if (!committed) {
    if (prior) {
      await tree.replaceAppStorage(id, storage)
      const point = joinRel('apps', id, 'restore-point.json')
      if (!prior.restorePoint && (await tree.vfs.exists(point))) await tree.vfs.delete(point)
      await tree.putApp(prior)
    } else if (head === null || JSON.parse(head).initializing === restoreId) {
      await tree.deleteApp(id, { rollbackRestore: true })
    } else throw Error('数据已更新，请核对后再恢复')
  }
  await requireOwner(tree, entry)
  await tree.vfs.delete(path(id))
  return committed
}

// The durable DB head is the commit marker. A failed rollback leaves the
// journal intact so the next boot can finish it after space is freed.
export async function recoverRecordRestores(tree: DurableTree) {
  if (!(await tree.vfs.exists(folder))) return
  for (const file of await tree.vfs.list(folder)) {
    let release
    try {
      release = await lease(file)
      const text = await readText(tree.vfs, path(file))
      if (text === null) continue
      const entry: Journal = JSON.parse(text)
      if (file !== entry.id || !entry.restoreId || (entry.prior && entry.prior.id !== entry.id))
        throw Error('恢复记录无效')
      await complete(tree, entry)
    } catch (error) {
      console.error('应用恢复未完成', error)
    } finally {
      release?.()
    }
  }
}

export async function beginRecordRestore(tree: DurableTree, id: string) {
  const key = path(id)
  const release = await lease(id)
  try {
    const prior = await tree.getApp(id, { restorePoint: true })
    const expected = await readText(tree.vfs, joinRel('apps', id, 'db/meta.json'))
    if (!prior && (expected !== null || (await tree.vfs.exists(joinRel('apps', id)))))
      throw Error('现有应用数据需要先恢复')
    if (await tree.vfs.exists(key)) throw Error('此应用正在恢复')
    const entry: Journal = {
      id,
      restoreId: crypto.randomUUID(),
      prior: prior ?? null,
      storage: await tree.getAppStorageSnapshot(id),
    }
    const dir = joinRel(folder, id, 'db')
    await ensureDir(tree.vfs, dir)
    const tmp = joinRel(dir, entry.restoreId + '.tmp')
    await tree.vfs.writeBytes(tmp, new TextEncoder().encode(JSON.stringify(entry)))
    if (!tree.vfs.commitHead || !(await tree.vfs.commitHead(tmp, key, null)))
      throw Error('此应用正在恢复')
    return {
      expected,
      restoreId: entry.restoreId,
      async cancel() {
        try {
          return await complete(tree, entry)
        } finally {
          release()
        }
      },
      async finish() {
        try {
          await requireOwner(tree, entry)
          await tree.vfs.delete(key)
        } catch {
          console.warn('恢复记录将在下次启动时清理')
        } finally {
          release()
        }
      },
    }
  } catch (error) {
    release()
    throw error
  }
}
