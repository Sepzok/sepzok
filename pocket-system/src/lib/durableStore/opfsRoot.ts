/**
 * OPFS durable leaf. Not the web default: desktop web with a local data
 * service uses HTTP → disk so third-party agents share `sepzok-data`.
 */
import {
  DURABLE_LEAF_LEFTOVERS,
  DURABLE_LEAF_NEXT,
} from '../engIdLeftovers.ts'

export const OPFS_LEAF_NEXT = DURABLE_LEAF_NEXT
/** @deprecated oldest leftover only — prefer DURABLE_LEAF_LEFTOVERS */
export const OPFS_LEAF_OLD =
  DURABLE_LEAF_LEFTOVERS[DURABLE_LEAF_LEFTOVERS.length - 1] ?? DURABLE_LEAF_NEXT
export const OPFS_LEAF_LEFTOVERS = DURABLE_LEAF_LEFTOVERS

export type OpfsFileLike = {
  getFile(): Promise<Blob>
  createWritable(): Promise<{
    write(data: BufferSource): Promise<void>
    close(): Promise<void>
  }>
}

export type OpfsDirLike = {
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<OpfsDirLike>
  getFileHandle(name: string, options?: { create?: boolean }): Promise<OpfsFileLike>
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>
  keys(): AsyncIterable<string>
}

async function listNames(dir: OpfsDirLike): Promise<string[]> {
  const names: string[] = []
  if (typeof dir.keys !== 'function') return names
  for await (const name of dir.keys()) names.push(name)
  return names
}

async function getDir(
  parent: OpfsDirLike,
  name: string,
  create: boolean,
): Promise<OpfsDirLike | null> {
  try {
    return await parent.getDirectoryHandle(name, create ? { create: true } : undefined)
  } catch {
    return null
  }
}

async function hasFile(dir: OpfsDirLike, name: string): Promise<boolean> {
  try {
    await dir.getFileHandle(name)
    return true
  } catch {
    return false
  }
}

export async function opfsLeafIsRealTree(dir: OpfsDirLike | null): Promise<boolean> {
  if (!dir) return false
  if (await hasFile(dir, 'workspace.json')) return true
  if (await hasFile(dir, 'index.json')) return true
  const workspaces = await getDir(dir, 'workspaces', false)
  if (!workspaces) return false
  for (const name of await listNames(workspaces)) {
    const child = await getDir(workspaces, name, false)
    if (child) return true
  }
  return false
}

/** True when the tree lists or stores at least one light-app directory. */
export async function opfsLeafHasAppPayload(dir: OpfsDirLike | null): Promise<boolean> {
  if (!dir) return false
  if (await hasFile(dir, 'index.json')) {
    try {
      const file = await dir.getFileHandle('index.json')
      const text = await (await file.getFile()).text()
      if (/"id"\s*:/.test(text)) return true
    } catch {
      /* fall through */
    }
  }
  const workspaces = await getDir(dir, 'workspaces', false)
  if (workspaces) {
    for (const wsName of await listNames(workspaces)) {
      const ws = await getDir(workspaces, wsName, false)
      if (!ws) continue
      const apps = await getDir(ws, 'apps', false)
      if (!apps) continue
      for (const appName of await listNames(apps)) {
        const app = await getDir(apps, appName, false)
        if (app) return true
      }
    }
  }
  const appsRoot = await getDir(dir, 'apps', false)
  if (appsRoot) {
    for (const appName of await listNames(appsRoot)) {
      const app = await getDir(appsRoot, appName, false)
      if (app) return true
    }
  }
  return false
}

/** Current leaf only. Does not stat or copy prior identity leaves. */
export async function resolveOpfsLeaf(
  storageRoot: OpfsDirLike,
  create: boolean,
): Promise<OpfsDirLike | null> {
  return getDir(storageRoot, OPFS_LEAF_NEXT, create)
}
