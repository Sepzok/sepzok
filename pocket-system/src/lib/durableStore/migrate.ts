import type { PocketApp } from '../../types.ts'
import { DurableTree } from './tree.ts'
import type {
  DurableBatchState,
  DurableNotifySnapshot,
  ExtrasSnapshot,
} from './types.ts'
import type { Vfs } from './vfs.ts'

export type AppsMigrateSource = {
  listAppIds(): Promise<string[]>
  getApp(id: string): Promise<PocketApp | undefined>
  getAppStorageSnapshot(appId: string): Promise<Record<string, string>>
  getPlayPackage(appId: string): Promise<ArrayBuffer | undefined>
  /** Optional for sources created before voxel storage was introduced. */
  getVoxelPackage?(appId: string): Promise<ArrayBuffer | undefined>
}

export function emptyBatch(sourceCount: number): DurableBatchState {
  return {
    ok: false,
    sourceCount,
    destCount: 0,
    at: Date.now(),
  }
}

async function countLiveApps(vfs: Vfs): Promise<{ ids: string[]; live: number }> {
  const dest = new DurableTree(vfs)
  const ids = await dest.listAppIds()
  let live = 0
  for (const id of ids) {
    if (await dest.hasAppMeta(id)) live += 1
  }
  return { ids, live }
}

export async function migrateAppsToTree(
  vfs: Vfs,
  source: AppsMigrateSource,
): Promise<DurableBatchState> {
  const tree = new DurableTree(vfs)
  const manifest = await tree.readManifest()
  if (tree.batchOk(manifest, 'apps')) {
    const { ids, live } = await countLiveApps(vfs)
    if (live > 0) {
      return {
        ok: true,
        sourceCount: ids.length,
        destCount: live,
        at: manifest?.batches?.apps?.at || Date.now(),
      }
    }
    const sourceIds = await source.listAppIds()
    if (ids.length === 0 && sourceIds.length === 0) {
      return {
        ok: true,
        sourceCount: 0,
        destCount: 0,
        at: manifest?.batches?.apps?.at || Date.now(),
      }
    }
  }

  await vfs.rmrf('.migrate').catch(() => {})
  const staging = new DurableTree(new PrefixedVfs(vfs, '.migrate'))
  const ids = await source.listAppIds()
  let destCount = 0
  try {
    for (const id of ids) {
      const app = await source.getApp(id)
      if (!app) continue
      await staging.putApp(app)
      const storage = await source.getAppStorageSnapshot(id)
      if (Object.keys(storage).length) {
        await staging.applyAppStorageMutation(id, { method: 'clear' })
        for (const [key, value] of Object.entries(storage)) {
          await staging.applyAppStorageMutation(id, {
            method: 'setItem',
            key,
            value,
          })
        }
      }
      const play = await source.getPlayPackage(id)
      if (play) await staging.putPlayPackage(id, play)
      const voxel = await source.getVoxelPackage?.(id)
      if (voxel) await staging.putVoxelPackage(id, voxel)
      destCount += 1
    }
    if (ids.length > 0 && destCount < ids.length) {
      await vfs.rmrf('.migrate').catch(() => {})
      return emptyBatch(ids.length)
    }
    await vfs.rmrf('apps').catch(() => {})
    await vfs.delete('index.json').catch(() => {})
    if (await vfs.exists('.migrate/apps')) {
      await renameTree(vfs, '.migrate/apps', 'apps')
    }
    if (await vfs.exists('.migrate/index.json')) {
      await vfs.rename('.migrate/index.json', 'index.json')
    }
    await vfs.rmrf('.migrate').catch(() => {})
    const live = new DurableTree(vfs)
    const { live: liveCount } = await countLiveApps(vfs)
    if (ids.length > 0 && liveCount < ids.length) {
      return emptyBatch(ids.length)
    }
    const state: DurableBatchState = {
      ok: true,
      sourceCount: ids.length,
      destCount: liveCount,
      at: Date.now(),
    }
    await live.markBatch('apps', state)
    return state
  } catch {
    await vfs.rmrf('.migrate').catch(() => {})
    return emptyBatch(ids.length)
  }
}

export async function migrateExtrasToTree(
  vfs: Vfs,
  extras: ExtrasSnapshot,
): Promise<DurableBatchState> {
  const tree = new DurableTree(vfs)
  const manifest = await tree.readManifest()
  const sourceCount =
    extras.scenes.length +
    extras.skins.length +
    extras.sessions.length +
    extras.rules.length +
    extras.grants.length +
    (extras.llmTraces?.length ?? 0)
  const extrasWasOk = tree.batchOk(manifest, 'extras')
  if (extrasWasOk) {
    const destCount = await tree.extrasCount()
    if (destCount > 0 || sourceCount === 0) {
      return manifest!.batches.extras!
    }
  }
  try {
    if (extrasWasOk) await tree.markBatch('extras', emptyBatch(sourceCount))
    await tree.writeExtrasSnapshot(extras)
    const destCount = await tree.extrasCount()
    if (sourceCount > 0 && destCount < sourceCount) {
      return emptyBatch(sourceCount)
    }
    const state: DurableBatchState = {
      ok: true,
      sourceCount,
      destCount,
      at: Date.now(),
    }
    await tree.markBatch('extras', state)
    return state
  } catch {
    return emptyBatch(sourceCount)
  }
}

export async function migrateNotifyToTree(
  vfs: Vfs,
  snap: DurableNotifySnapshot,
): Promise<DurableBatchState> {
  const tree = new DurableTree(vfs)
  const manifest = await tree.readManifest()
  const sourceCount = snap.reminders.length + snap.alerts.length
  const notifyWasOk = tree.batchOk(manifest, 'notify')
  if (notifyWasOk) {
    const destCount = await tree.notifyCount()
    if (destCount > 0 || sourceCount === 0) {
      return manifest!.batches.notify!
    }
  }
  try {
    if (notifyWasOk) await tree.markBatch('notify', emptyBatch(sourceCount))
    await tree.writeNotifySnapshot(snap)
    const destCount = await tree.notifyCount()
    if (sourceCount > 0 && destCount < sourceCount) {
      return emptyBatch(sourceCount)
    }
    const state: DurableBatchState = {
      ok: true,
      sourceCount,
      destCount,
      at: Date.now(),
    }
    await tree.markBatch('notify', state)
    return state
  } catch {
    return emptyBatch(sourceCount)
  }
}

class PrefixedVfs implements Vfs {
  private inner: Vfs
  private prefix: string

  constructor(inner: Vfs, prefix: string) {
    this.inner = inner
    this.prefix = prefix
  }

  private wrap(path: string): string {
    return `${this.prefix}/${path}`
  }

  readBytes(path: string) {
    return this.inner.readBytes(this.wrap(path))
  }
  writeBytes(path: string, bytes: Uint8Array) {
    return this.inner.writeBytes(this.wrap(path), bytes)
  }
  delete(path: string) {
    return this.inner.delete(this.wrap(path))
  }
  list(dir: string) {
    return this.inner.list(this.wrap(dir))
  }
  mkdir(dir: string) {
    return this.inner.mkdir(this.wrap(dir))
  }
  exists(path: string) {
    return this.inner.exists(this.wrap(path))
  }
  rmrf(dir: string) {
    return this.inner.rmrf(this.wrap(dir))
  }
  rename(from: string, to: string) {
    return this.inner.rename(this.wrap(from), this.wrap(to))
  }
}

async function renameTree(vfs: Vfs, from: string, to: string): Promise<void> {
  const names = await vfs.list(from)
  await vfs.mkdir(to)
  for (const name of names) {
    const src = `${from}/${name}`
    const dest = `${to}/${name}`
    const children = await vfs.list(src).catch(() => [])
    if (children.length > 0) {
      await renameTree(vfs, src, dest)
      continue
    }
    const bytes = await vfs.readBytes(src)
    if (bytes !== null) {
      await vfs.writeBytes(dest, bytes)
      continue
    }
    await renameTree(vfs, src, dest)
  }
}
