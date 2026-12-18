import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { emptyDoc } from '../doc/ops.ts'
import { createWork, deleteWork, duplicateWork, importHostDoc, loadWorksIndex, readWorkDoc } from './works.ts'

const mem = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (key: string) => mem.get(key) ?? null,
    setItem: (key: string, value: string) => {
      mem.set(key, value)
    },
    removeItem: (key: string) => {
      mem.delete(key)
    },
    clear: () => mem.clear(),
  },
})

afterEach(() => {
  localStorage.clear()
})

describe('draw works library', () => {
  it('importHostDoc adds a library item on demand', () => {
    const doc = emptyDoc({ name: '从应用库', kind: 'icon' })
    const row = importHostDoc(doc)
    assert.equal(row.doc.name, '从应用库')
    assert.equal(loadWorksIndex().items.length, 1)
    assert.ok(readWorkDoc(row.id))
  })

  it('creates, duplicates, and deletes画稿', () => {
    const a = createWork('icon')
    assert.equal(a.doc.kind, 'icon')
    const b = createWork('sprite')
    assert.deepEqual(
      loadWorksIndex().items.map((item) => item.kind),
      ['sprite', 'icon'],
    )
    const copy = duplicateWork(a.id)
    assert.equal(copy?.doc.name, '未命名画稿 副本')
    assert.ok(readWorkDoc(a.id))
    const after = deleteWork(b.id)
    assert.equal(
      after.items.some((item) => item.id === b.id),
      false,
    )
  })
})
