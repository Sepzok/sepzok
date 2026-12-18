import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  OPFS_LEAF_LEFTOVERS,
  OPFS_LEAF_NEXT,
  OPFS_LEAF_OLD,
  opfsLeafHasAppPayload,
  opfsLeafIsRealTree,
  resolveOpfsLeaf,
  type OpfsDirLike,
  type OpfsFileLike,
} from './opfsRoot.ts'
import { installOpfsStorageRootForTests, OpfsVfs } from './opfsVfs.ts'

class MemFile implements OpfsFileLike {
  bytes = new Uint8Array()

  async getFile(): Promise<Blob> {
    return new Blob([this.bytes])
  }

  async createWritable(): Promise<{
    write(data: BufferSource): Promise<void>
    close(): Promise<void>
  }> {
    const chunks: Uint8Array[] = []
    return {
      async write(data: BufferSource) {
        chunks.push(
          data instanceof ArrayBuffer
            ? new Uint8Array(data)
            : new Uint8Array(
                data.buffer,
                data.byteOffset,
                data.byteLength,
              ),
        )
      },
      close: async () => {
        const total = chunks.reduce((n, c) => n + c.byteLength, 0)
        const out = new Uint8Array(total)
        let offset = 0
        for (const chunk of chunks) {
          out.set(chunk, offset)
          offset += chunk.byteLength
        }
        this.bytes = out
      },
    }
  }
}

class MemDir implements OpfsDirLike {
  readonly entries = new Map<string, MemDir | MemFile>()

  async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<OpfsDirLike> {
    const hit = this.entries.get(name)
    if (hit instanceof MemDir) return hit
    if (hit) throw new Error('not a directory')
    if (!options?.create) throw new Error('missing directory')
    const dir = new MemDir()
    this.entries.set(name, dir)
    return dir
  }

  async getFileHandle(name: string, options?: { create?: boolean }): Promise<OpfsFileLike> {
    const hit = this.entries.get(name)
    if (hit instanceof MemFile) return hit
    if (hit) throw new Error('not a file')
    if (!options?.create) throw new Error('missing file')
    const file = new MemFile()
    this.entries.set(name, file)
    return file
  }

  async removeEntry(name: string): Promise<void> {
    if (!this.entries.has(name)) throw new Error('missing')
    this.entries.delete(name)
  }

  async *keys(): AsyncIterable<string> {
    yield* this.entries.keys()
  }
}

async function writeFile(dir: OpfsDirLike, path: string, body: string): Promise<void> {
  const parts = path.split('/')
  const name = parts.pop()!
  let cur = dir
  for (const part of parts) {
    cur = await cur.getDirectoryHandle(part, { create: true })
  }
  const file = await cur.getFileHandle(name, { create: true })
  const writable = await file.createWritable()
  await writable.write(new TextEncoder().encode(body))
  await writable.close()
}

async function readFile(dir: OpfsDirLike, path: string): Promise<string> {
  const parts = path.split('/')
  const name = parts.pop()!
  let cur = dir
  for (const part of parts) {
    cur = await cur.getDirectoryHandle(part)
  }
  const file = await cur.getFileHandle(name)
  return new TextDecoder().decode(await (await file.getFile()).arrayBuffer())
}

afterEach(() => {
  installOpfsStorageRootForTests(null)
})

describe('opfs durable leaf', () => {
  it('does not keep prior identity leaves', () => {
    assert.equal(OPFS_LEAF_OLD, OPFS_LEAF_NEXT)
    assert.deepEqual([...OPFS_LEAF_LEFTOVERS], [])
  })

  it('empty sepzok-data/apps is not a real tree', async () => {
    const root = new MemDir()
    await root.getDirectoryHandle(`${OPFS_LEAF_NEXT}`, { create: true })
    const next = await root.getDirectoryHandle(OPFS_LEAF_NEXT)
    await next.getDirectoryHandle('apps', { create: true })
    assert.equal(await opfsLeafIsRealTree(next), false)
    const old = await root.getDirectoryHandle('pocket-data', { create: true })
    await writeFile(old, 'workspace.json', '{"applied":"anonymous"}')
    await old.getDirectoryHandle('workspaces', { create: true }).then((ws) =>
      ws.getDirectoryHandle('anonymous', { create: true }),
    )
    assert.equal(await opfsLeafIsRealTree(old), true)
    assert.equal(await opfsLeafHasAppPayload(old), false)
  })

  it('does not copy a prior leaf into sepzok-data', async () => {
    const root = new MemDir()
    const old = await root.getDirectoryHandle('pocket-data', { create: true })
    await writeFile(old, 'workspace.json', '{"applied":"cloud_user"}')
    await writeFile(
      old,
      'workspaces/cloud_user/apps/app-1/files/index.html',
      '<header>Ledger</header>',
    )
    const resolved = await resolveOpfsLeaf(root, false)
    assert.equal(resolved, null)
    assert.equal(root.entries.has('pocket-data'), true)
    assert.equal(root.entries.has(OPFS_LEAF_NEXT), false)
    assert.equal(
      await readFile(old, 'workspaces/cloud_user/apps/app-1/files/index.html'),
      '<header>Ledger</header>',
    )
  })

  it('does not read a prior leaf when next has no apps', async () => {
    const root = new MemDir()
    const next = await root.getDirectoryHandle(OPFS_LEAF_NEXT, { create: true })
    await writeFile(next, 'workspace.json', '{"applied":"cloud_user"}')
    await writeFile(next, 'index.json', '{"apps":[]}')
    const old = await root.getDirectoryHandle('sepzap-data', { create: true })
    await writeFile(old, 'workspace.json', '{"applied":"cloud_user"}')
    await writeFile(
      old,
      'workspaces/cloud_user/apps/kept/files/index.html',
      '<header>Kept</header>',
    )

    const resolved = await resolveOpfsLeaf(root, false)
    assert.equal(resolved, next)
    await assert.rejects(() =>
      readFile(resolved!, 'workspaces/cloud_user/apps/kept/files/index.html'),
    )
    assert.equal(root.entries.has('sepzap-data'), true)
    assert.equal(
      await readFile(old, 'workspaces/cloud_user/apps/kept/files/index.html'),
      '<header>Kept</header>',
    )
  })

  it('neither tree returns null without mkdir when create is false', async () => {
    const root = new MemDir()
    const resolved = await resolveOpfsLeaf(root, false)
    assert.equal(resolved, null)
    assert.equal(root.entries.has(OPFS_LEAF_NEXT), false)
  })

  it('populated next is preferred over leftover', async () => {
    const root = new MemDir()
    const next = await root.getDirectoryHandle(OPFS_LEAF_NEXT, { create: true })
    await writeFile(next, 'workspace.json', '{"applied":"anonymous"}')
    await writeFile(
      next,
      'workspaces/anonymous/apps/current/files/index.html',
      '<header>Current</header>',
    )
    const old = await root.getDirectoryHandle('sepzap-data', { create: true })
    await writeFile(old, 'workspace.json', '{"applied":"stale"}')
    await writeFile(
      old,
      'workspaces/anonymous/apps/old/files/index.html',
      '<header>Old</header>',
    )
    const resolved = await resolveOpfsLeaf(root, false)
    assert.equal(
      await readFile(resolved!, 'workspaces/anonymous/apps/current/files/index.html'),
      '<header>Current</header>',
    )
    assert.equal(root.entries.has('sepzap-data'), true)
    await assert.rejects(() =>
      readFile(resolved!, 'workspaces/anonymous/apps/old/files/index.html'),
    )
  })

  it('failed copy does not drop the old tree', async () => {
    const root = new MemDir()
    const old = await root.getDirectoryHandle('pocket-data', { create: true })
    await writeFile(old, 'workspace.json', '{"applied":"cloud_user"}')
    await writeFile(
      old,
      'workspaces/cloud_user/apps/app-1/files/index.html',
      '<header>Keep</header>',
    )
    root.entries.set(OPFS_LEAF_NEXT, new MemFile())
    await resolveOpfsLeaf(root, false)
    assert.equal(await readFile(old, 'workspace.json'), '{"applied":"cloud_user"}')
    assert.ok(root.entries.get(OPFS_LEAF_NEXT) instanceof MemFile)
  })
})

describe('OpfsVfs leaf name', () => {
  it('writes under sepzok-data, not leftover leaves', async () => {
    const root = new MemDir()
    installOpfsStorageRootForTests(root)
    const vfs = new OpfsVfs()
    await vfs.writeBytes('workspace.json', new TextEncoder().encode('{"applied":"anonymous"}'))
    assert.ok(root.entries.has(OPFS_LEAF_NEXT))
    assert.equal(root.entries.has('pocket-data'), false)
    assert.equal(root.entries.has('sepzap-data'), false)
    assert.equal(await vfs.readBytes('workspace.json').then((b) => new TextDecoder().decode(b!)), '{"applied":"anonymous"}')
  })

  it('read does not create a sepzok-data leaf', async () => {
    const root = new MemDir()
    installOpfsStorageRootForTests(root)
    const vfs = new OpfsVfs()
    assert.equal(await vfs.readBytes('workspace.json'), null)
    assert.equal(root.entries.has(OPFS_LEAF_NEXT), false)
  })
})
