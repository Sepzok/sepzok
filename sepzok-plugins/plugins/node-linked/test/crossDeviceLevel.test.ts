import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  defaultRemoteUseOpenMode,
  resolveCrossDeviceLevel,
} from '../web/home/crossDeviceLevel.ts'
import { resetMineShareScopeMigrationForTests, setMineShareScope } from '../../../src/lib/mineBridge.ts'
import '../../../src/lib/mineBridge.install.test.ts'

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

describe('crossDeviceLevel', () => {
  it('defaults sync for all-share; remote_use when none', () => {
    assert.equal(defaultRemoteUseOpenMode(), 'peer_data')
    assert.equal(resolveCrossDeviceLevel('a.pkg'), 'sync')
    setMineShareScope('a.pkg', { mode: 'none' })
    assert.equal(resolveCrossDeviceLevel('a.pkg'), 'remote_use')
  })

  it('peer filter: unselected peer is remote_use', () => {
    setMineShareScope('a.pkg', { mode: 'peers', peerIds: ['desk'] })
    assert.equal(resolveCrossDeviceLevel('a.pkg', 'desk'), 'sync')
    assert.equal(resolveCrossDeviceLevel('a.pkg', 'phone'), 'remote_use')
  })
})
