import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  MINE_SHARE_SCOPE_KEY,
  MINE_SPACE_APPS_KEY,
  getMineShareScope,
  mayExportAppRecords,
  mayExportAppToMinePeer,
  mineAppPackageKey,
  resetMineShareScopeMigrationForTests,
  setMineShareScope,
} from './mineShareScope.ts'
import { hostStorageSet } from '../../../../src/lib/hostStorage.ts'

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  resetMineShareScopeMigrationForTests()
  const g = globalThis as unknown as {
    localStorage: {
      getItem: (k: string) => string | null
      setItem: (k: string, v: string) => void
      removeItem: (k: string) => void
    }
  }
  g.localStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v)
    },
    removeItem: (k) => {
      mem.delete(k)
    },
  }
})

describe('mineShareScope', () => {
  it('defaults to all when no legacy and no entry', () => {
    assert.deepEqual(getMineShareScope('notes.pkg'), { mode: 'all' })
    assert.equal(mayExportAppRecords('notes.pkg'), true)
    assert.equal(mayExportAppToMinePeer('notes.pkg', 'desk'), true)
  })

  it('none exports to zero peers', () => {
    setMineShareScope('notes.pkg', { mode: 'none' })
    assert.equal(mayExportAppRecords('notes.pkg'), false)
    assert.equal(mayExportAppToMinePeer('notes.pkg', 'desk'), false)
  })

  it('peers mode only allows selected deviceIds', () => {
    setMineShareScope('notes.pkg', {
      mode: 'peers',
      peerIds: ['desk', 'phone'],
    })
    assert.equal(mayExportAppRecords('notes.pkg'), true)
    assert.equal(mayExportAppToMinePeer('notes.pkg', 'desk'), true)
    assert.equal(mayExportAppToMinePeer('notes.pkg', 'tablet'), false)
  })

  it('migrates non-empty legacy opt-in: listed=all, others=none', () => {
    hostStorageSet(MINE_SPACE_APPS_KEY, JSON.stringify(['shared.pkg']))
    resetMineShareScopeMigrationForTests()
    assert.deepEqual(getMineShareScope('shared.pkg'), { mode: 'all' })
    assert.equal(mayExportAppRecords('shared.pkg'), true)
    assert.deepEqual(getMineShareScope('private.pkg'), { mode: 'none' })
    assert.equal(mayExportAppRecords('private.pkg'), false)
    assert.ok(mem.has(MINE_SHARE_SCOPE_KEY) || mem.has('sepzok.mineShareScope.v1'))
  })

  it('empty legacy list keeps default all', () => {
    hostStorageSet(MINE_SPACE_APPS_KEY, JSON.stringify([]))
    resetMineShareScopeMigrationForTests()
    assert.deepEqual(getMineShareScope('any.pkg'), { mode: 'all' })
    assert.equal(mayExportAppRecords('any.pkg'), true)
  })

  it('mineAppPackageKey matches share-picker packageKey || id', () => {
    assert.equal(
      mineAppPackageKey({ id: 'app-1', packageKey: 'notes.pkg' }),
      'notes.pkg',
    )
    assert.equal(mineAppPackageKey({ id: 'perf-chat-000' }), 'perf-chat-000')
    assert.equal(mineAppPackageKey({ id: 'x', packageKey: '  ' }), 'x')
  })
})
