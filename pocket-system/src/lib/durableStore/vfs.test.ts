import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MemoryVfs } from './memoryVfs.ts'
import { destPathFromAtomicTmp, readJson, readText, writeText } from './vfs.ts'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((next) => {
    resolve = next
  })
  return { promise, resolve }
}

describe('writeText', () => {
  it('commits via a unique sibling tmp file', async () => {
    const vfs = new MemoryVfs()
    await writeText(vfs, 'note.txt', 'hello')
    const destWrites: string[] = []
    const inner = vfs.writeBytes.bind(vfs)
    vfs.writeBytes = async (path, bytes) => {
      destWrites.push(path)
      return inner(path, bytes)
    }
    await writeText(vfs, 'note.txt', 'world')
    assert.match(destWrites[0] || '', /^note\.txt\.\d+-[0-9a-f]+\.tmp$/i)
    assert.equal(destPathFromAtomicTmp(destWrites[0] || ''), 'note.txt')
    assert.equal(await readText(vfs, 'note.txt'), 'world')
  })

  it('does not delete dest before renaming the tmp into place', async () => {
    const vfs = new MemoryVfs()
    await writeText(vfs, 'index.json', '{"apps":[{"id":"keep"}]}')
    const deleted: string[] = []
    const innerDelete = vfs.delete.bind(vfs)
    vfs.delete = async (path) => {
      deleted.push(path)
      return innerDelete(path)
    }
    await writeText(vfs, 'index.json', '{"apps":[{"id":"keep"},{"id":"next"}]}')
    assert.equal(deleted.includes('index.json'), false)
    assert.equal(await readText(vfs, 'index.json'), '{"apps":[{"id":"keep"},{"id":"next"}]}')
  })

  it('concurrent writes to the same dest use distinct tmp sessions', async () => {
    const vfs = new MemoryVfs()
    const inflight = new Set<string>()
    const tmpPaths: string[] = []
    const inner = vfs.writeBytes.bind(vfs)
    const firstEntered = deferred<void>()
    const secondEntered = deferred<void>()
    vfs.writeBytes = async (path, bytes) => {
      if (path.endsWith('.tmp')) {
        if (inflight.has(path)) throw new Error('overlapping write session')
        inflight.add(path)
        tmpPaths.push(path)
        try {
          if (tmpPaths.length === 1) {
            firstEntered.resolve()
            await secondEntered.promise
          } else {
            secondEntered.resolve()
          }
          return await inner(path, bytes)
        } finally {
          inflight.delete(path)
        }
      }
      return inner(path, bytes)
    }
    const first = writeText(vfs, 'note.txt', 'alpha')
    await firstEntered.promise
    const second = writeText(vfs, 'note.txt', 'beta')
    await Promise.all([first, second])
    assert.equal(tmpPaths.length, 2)
    assert.notEqual(tmpPaths[0], tmpPaths[1])
    assert.match(tmpPaths[0] || '', /^note\.txt\.\d+-[0-9a-f]+\.tmp$/i)
    assert.match(tmpPaths[1] || '', /^note\.txt\.\d+-[0-9a-f]+\.tmp$/i)
    const text = await readText(vfs, 'note.txt')
    assert.ok(text === 'alpha' || text === 'beta')
  })
})

describe('readJson', () => {
  it('treats empty or invalid JSON as missing', async () => {
    const vfs = new MemoryVfs()
    await writeText(vfs, 'empty.json', '')
    await writeText(vfs, 'spaces.json', '  \n')
    await writeText(vfs, 'bad.json', '{')
    assert.equal(await readJson(vfs, 'empty.json'), null)
    assert.equal(await readJson(vfs, 'spaces.json'), null)
    assert.equal(await readJson(vfs, 'bad.json'), null)
    assert.equal(await readJson(vfs, 'missing.json'), null)
  })
})
