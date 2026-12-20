import { MemoryVfs } from './memoryVfs.ts'
import {
  migrateAppsToTree,
  migrateExtrasToTree,
  migrateNotifyToTree,
} from './migrate.ts'
import {
  createIdbAppsSource,
  readIdbExtras,
  readIdbNotify,
} from './idbSource.ts'
import { hasNativeDataStore } from './nativeRpc.ts'
import { NativeVfs } from './nativeVfs.ts'
import { DurableTree } from './tree.ts'
import type { Vfs } from './vfs.ts'
import {
  chooseDurableBackend,
  shouldMigrateFromIdb,
  type DurableBackend,
} from './backend.ts'
import { HttpVfs, probeLocalDataStore } from './httpVfs.ts'
import { PrefixVfs } from '../workspace/prefixVfs.ts'
import {
  desiredWorkspaceId,
  workspaceDir,
} from '../workspace/id.ts'
import {
  migrateLegacyRoot,
  syncAppliedFromMeta,
} from '../workspace/migrate.ts'
import { transferToDesired } from '../workspace/transfer.ts'

declare const __COMMUNITY_STATIC_WEB__: boolean

export type DurableKind = 'idb' | 'tree'

export type DurableRuntime = {
  kind: DurableKind
  tree: DurableTree | null
  appsReady: boolean
  extrasReady: boolean
}

const transientTrees = new WeakSet<DurableTree>()
export function isTransientTree(tree:DurableTree) { return transientTrees.has(tree) }

let testVfs: Vfs | null = null
let runtimePromise: Promise<DurableRuntime> | null = null

export function installDurableTestVfs(vfs: Vfs | null): void {
  testVfs = vfs
  runtimePromise = null
}

export function resetDurableRuntime(): void {
  runtimePromise = null
}

export async function pickDurableVfs(): Promise<{
  vfs: Vfs
  backend: DurableBackend | 'test'
}> {
  if (testVfs) return { vfs: testVfs, backend: 'test' }
  if (hasNativeDataStore()) return { vfs: new NativeVfs(), backend: 'native' }
  if (typeof __COMMUNITY_STATIC_WEB__ !== 'undefined' && __COMMUNITY_STATIC_WEB__) {
    const { openIndexedDbVfs } = await import('./indexedDbVfs.ts')
    return { vfs: await openIndexedDbVfs(), backend: 'indexeddb' }
  }
  const hasLocalData = await probeLocalDataStore()
  const backend = chooseDurableBackend({
    hasNative: false,
    hasLocalData,
  })
  if (backend === 'http') return { vfs: new HttpVfs(), backend }
  return { vfs: new MemoryVfs(), backend: 'memory' }
}

export async function durableTreeIfReady(
  extras = false,
): Promise<DurableTree | null> {
  const rt = await ensureDurableRuntime()
  if (rt.kind !== 'tree' || !rt.tree || !rt.appsReady) return null
  if (extras && !rt.extrasReady) return null
  return rt.tree
}

export async function durableNotifyIfReady(): Promise<DurableTree | null> {
  const tree = await durableTreeIfReady()
  if (!tree) return null
  const manifest = await tree.readManifest()
  if (!tree.batchOk(manifest, 'notify')) return null
  return tree
}

export async function ensureDurableRuntime(): Promise<DurableRuntime> {
  if (!runtimePromise) runtimePromise = bootRuntime()
  return runtimePromise
}

async function markTreeReady(tree: DurableTree): Promise<void> {
  const ids = await tree.listAppIds()
  const manifest = await tree.readManifest()
  if (!tree.batchOk(manifest, 'apps')) {
    await tree.markBatch('apps', {
      ok: true,
      sourceCount: ids.length,
      destCount: ids.length,
      at: Date.now(),
    })
  }
  const next = await tree.readManifest()
  if (!tree.batchOk(next, 'extras')) {
    await tree.markBatch('extras', {
      ok: true,
      sourceCount: 0,
      destCount: 0,
      at: Date.now(),
    })
  }
  const after = await tree.readManifest()
  if (!tree.batchOk(after, 'notify')) {
    await tree.markBatch('notify', {
      ok: true,
      sourceCount: 0,
      destCount: 0,
      at: Date.now(),
    })
  }
}

async function bootWithoutIdb(vfs: Vfs): Promise<DurableRuntime> {
  const tree = new DurableTree(vfs)
  await markTreeReady(tree)
  const { hydrateLibraryChrome } = await import('./libraryChrome.ts')
  await hydrateLibraryChrome(tree)
  return {
    kind: 'tree',
    tree,
    appsReady: true,
    extrasReady: true,
  }
}

async function wrapWorkspaceVfs(
  root: Vfs,
  backend: DurableBackend | 'test',
): Promise<Vfs> {
  if (backend === 'test') return root
  await syncAppliedFromMeta(root)
  const desired = desiredWorkspaceId()
  await migrateLegacyRoot(root, desired)
  const applied = await transferToDesired(root, desired)
  return new PrefixVfs(root, workspaceDir(applied))
}

/** Test helper: run migrate/adopt/prefix on an unprefixed root. */
export async function wrapWorkspaceVfsForTests(root: Vfs): Promise<Vfs> {
  return wrapWorkspaceVfs(root, 'memory')
}

async function bootRuntime(): Promise<DurableRuntime> {
  const { vfs: root, backend } = await pickDurableVfs()
  const vfs = await wrapWorkspaceVfs(root, backend)
  if (backend!=='memory' && await vfs.exists('record-restores')) {
    const {recoverRecordRestores}=await import('./recordRestore.ts')
    await recoverRecordRestores(new DurableTree(vfs))
  }
  if (backend === 'test' || !shouldMigrateFromIdb(backend)) {
    const runtime=await bootWithoutIdb(vfs)
    if(backend==='memory' && runtime.tree)transientTrees.add(runtime.tree)
    return runtime
  }
  const apps = await migrateAppsToTree(vfs, createIdbAppsSource())
  if (!apps.ok) {
    return { kind: 'idb', tree: new DurableTree(vfs), appsReady: false, extrasReady: false }
  }
  const extrasSnap = await readIdbExtras()
  const extras = await migrateExtrasToTree(vfs, extrasSnap)
  await migrateNotifyToTree(vfs, await readIdbNotify())
  const tree = new DurableTree(vfs)
  if (extras.ok) {
    const { hydrateLibraryChrome } = await import('./libraryChrome.ts')
    await hydrateLibraryChrome(tree)
  }
  return {
    kind: 'tree',
    tree,
    appsReady: true,
    extrasReady: extras.ok,
  }
}

export async function requireTree(): Promise<DurableTree> {
  const rt = await ensureDurableRuntime()
  if (rt.kind !== 'tree' || !rt.tree || !rt.appsReady) {
    throw new Error('durable tree not ready')
  }
  return rt.tree
}

/** Test helper: skip IDB and boot a memory tree as committed. */
export async function bootMemoryTreeForTests(): Promise<DurableTree> {
  const vfs = new MemoryVfs()
  const tree = new DurableTree(vfs)
  await markTreeReady(tree)
  installDurableTestVfs(vfs)
  runtimePromise = Promise.resolve({
    kind: 'tree',
    tree,
    appsReady: true,
    extrasReady: true,
  })
  return tree
}
