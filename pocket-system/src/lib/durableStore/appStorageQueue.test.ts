import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DurableTree } from './tree.ts'
import { MemoryVfs } from './memoryVfs.ts'

class LagReadVfs extends MemoryVfs {
  override async readBytes(path: string): Promise<Uint8Array | null> {
    const bytes = await super.readBytes(path)
    await new Promise((resolve) => setTimeout(resolve, 40))
    return bytes
  }
}

describe('app storage write queue', () => {
  it('keeps both keys when two setItem calls overlap a slow read', async () => {
    const tree = new DurableTree(new LagReadVfs())
    await Promise.all([
      tree.applyAppStorageMutation('app-1', {
        method: 'setItem',
        key: 'a',
        value: '1',
      }),
      tree.applyAppStorageMutation('app-1', {
        method: 'setItem',
        key: 'b',
        value: '2',
      }),
    ])
    assert.deepEqual(await tree.getAppStorageSnapshot('app-1'), {
      a: '1',
      b: '2',
    })
  })

  it('still applies the next mutation after a write fails', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const orig = vfs.writeBytes.bind(vfs)
    let fail = true
    vfs.writeBytes = async (path, bytes) => {
      if (fail && path.includes('storage.json')) {
        fail = false
        throw new Error('disk full')
      }
      return orig(path, bytes)
    }
    await assert.rejects(
      () =>
        tree.applyAppStorageMutation('app-1', {
          method: 'setItem',
          key: 'a',
          value: '1',
        }),
      /disk full/,
    )
    await tree.applyAppStorageMutation('app-1', {
      method: 'setItem',
      key: 'b',
      value: '2',
    })
    assert.deepEqual(await tree.getAppStorageSnapshot('app-1'), { b: '2' })
  })

  it('does not let an in-flight setItem overwrite a queued replace', async () => {
    const tree = new DurableTree(new LagReadVfs())
    await tree.applyAppStorageMutation('app-1', {
      method: 'setItem',
      key: 'keep',
      value: '1',
    })
    const setItem = tree.applyAppStorageMutation('app-1', {
      method: 'setItem',
      key: 'late',
      value: 'x',
    })
    const replace = tree.replaceAppStorage('app-1', { added: '2' })
    await Promise.all([setItem, replace])
    assert.deepEqual(await tree.getAppStorageSnapshot('app-1'), { added: '2' })
  })
})
