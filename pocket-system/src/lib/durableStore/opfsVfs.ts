import { assertSafeRelPath } from './paths.ts'
import { resolveOpfsLeaf, type OpfsDirLike } from './opfsRoot.ts'
import type { Vfs } from './vfs.ts'

/** Present for leftover OPFS trees. Web default is HTTP disk or memory, not this. */

let testStorageRoot: OpfsDirLike | undefined

export function installOpfsStorageRootForTests(root: OpfsDirLike | null): void {
  testStorageRoot = root ?? undefined
}

async function storageRoot(): Promise<OpfsDirLike> {
  if (testStorageRoot) return testStorageRoot
  if (!navigator.storage?.getDirectory) {
    throw new Error('OPFS unavailable')
  }
  return navigator.storage.getDirectory() as unknown as OpfsDirLike
}

async function rootHandle(create: boolean): Promise<OpfsDirLike | null> {
  return resolveOpfsLeaf(await storageRoot(), create)
}

async function walk(
  rel: string,
  create: boolean,
): Promise<{ dir: OpfsDirLike; name: string } | null> {
  const n = assertSafeRelPath(rel)
  const parts = n.split('/')
  const name = parts.pop()!
  const root = await rootHandle(create)
  if (!root) return null
  let dir = root
  for (const part of parts) {
    try {
      dir = await dir.getDirectoryHandle(part, create ? { create: true } : undefined)
    } catch {
      return null
    }
  }
  return { dir, name }
}

export function canUseOpfs(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.storage?.getDirectory === 'function'
  )
}

export class OpfsVfs implements Vfs {
  async readBytes(path: string): Promise<Uint8Array | null> {
    const hit = await walk(path, false)
    if (!hit) return null
    try {
      const file = await hit.dir.getFileHandle(hit.name)
      const blob = await file.getFile()
      return new Uint8Array(await blob.arrayBuffer())
    } catch {
      return null
    }
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    const hit = await walk(path, true)
    if (!hit) throw new Error('opfs write failed')
    const file = await hit.dir.getFileHandle(hit.name, { create: true })
    const writable = await file.createWritable()
    const copy = new ArrayBuffer(bytes.byteLength)
    new Uint8Array(copy).set(bytes)
    await writable.write(copy)
    await writable.close()
  }

  async delete(path: string): Promise<void> {
    const hit = await walk(path, false)
    if (!hit) return
    try {
      await hit.dir.removeEntry(hit.name)
    } catch {
      /* missing */
    }
  }

  async list(dirPath: string): Promise<string[]> {
    const n = assertSafeRelPath(dirPath)
    const root = await rootHandle(false)
    if (!root) return []
    let dir = root
    for (const part of n.split('/')) {
      try {
        dir = await dir.getDirectoryHandle(part)
      } catch {
        return []
      }
    }
    const names: string[] = []
    if (typeof dir.keys === 'function') {
      for await (const name of dir.keys()) names.push(name)
    }
    return names.sort()
  }

  async mkdir(dirPath: string): Promise<void> {
    const n = assertSafeRelPath(dirPath)
    const root = await rootHandle(true)
    if (!root) throw new Error('opfs mkdir failed')
    let dir = root
    for (const part of n.split('/')) {
      dir = await dir.getDirectoryHandle(part, { create: true })
    }
  }

  async exists(path: string): Promise<boolean> {
    const hit = await walk(path, false)
    if (!hit) return false
    try {
      await hit.dir.getFileHandle(hit.name)
      return true
    } catch {
      try {
        await hit.dir.getDirectoryHandle(hit.name)
        return true
      } catch {
        return false
      }
    }
  }

  async rmrf(dirPath: string): Promise<void> {
    const n = assertSafeRelPath(dirPath)
    const parts = n.split('/')
    const name = parts.pop()!
    const root = await rootHandle(false)
    if (!root) return
    let dir = root
    for (const part of parts) {
      try {
        dir = await dir.getDirectoryHandle(part)
      } catch {
        return
      }
    }
    try {
      await dir.removeEntry(name, { recursive: true })
    } catch {
      /* missing */
    }
  }

  async rename(from: string, to: string): Promise<void> {
    const bytes = await this.readBytes(from)
    if (!bytes) throw new Error(`opfs rename missing ${from}`)
    await this.writeBytes(to, bytes)
    await this.delete(from)
  }
}
