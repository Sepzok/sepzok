import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { getApp, putApp, resetRestorePointPeelForTests } from '../db.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from '../durableStore/runtime.ts'
import { derivedUserPackageKey } from '../exportImport.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { ANONYMOUS_WORKSPACE_ID, writeAppliedWorkspaceId } from '../workspace/id.ts'
import {
  HOST_DATA_UPGRADE_STEPS,
  HOST_DATA_UPGRADE_VERSION,
  hostDataUpgradeVersionKey,
  readStoredHostDataUpgradeVersion,
  runHostDataUpgrades,
  writeHostDataUpgradeVersion,
} from './index.ts'

const memory = new Map<string, string>()
const original = globalThis.localStorage

beforeEach(() => {
  memory.clear()
  writeAppliedWorkspaceId(ANONYMOUS_WORKSPACE_ID)
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null
      },
      setItem(key: string, value: string) {
        memory.set(key, String(value))
      },
      removeItem(key: string) {
        memory.delete(key)
      },
    },
  })
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: original,
  })
  resetRestorePointPeelForTests()
  installDurableTestVfs(null)
  resetDurableRuntime()
})

describe('hostDataUpgrades', () => {
  it('tip matches registered steps', () => {
    assert.equal(HOST_DATA_UPGRADE_VERSION, 8)
    assert.deepEqual(
      HOST_DATA_UPGRADE_STEPS.map((s) => s.to),
      [1, 2, 3, 4, 5, 6, 7, 8],
    )
  })

  it('runs from 0 to tip and backfills packageKey', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'app-old',
      name: '旧应用',
      description: '',
      files: { 'index.html': '<p>x</p>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    const first = await runHostDataUpgrades()
    assert.equal(first.from, 0)
    assert.equal(first.to, HOST_DATA_UPGRADE_VERSION)
    assert.equal(first.ranSteps, 8)
    assert.equal(first.dirty, true)
    assert.equal(readStoredHostDataUpgradeVersion(), 8)
    assert.equal(
      (await getApp('app-old'))?.packageKey,
      derivedUserPackageKey('app-old'),
    )
    const second = await runHostDataUpgrades()
    assert.equal(second.ranSteps, 0)
    assert.equal(second.from, 8)
    assert.equal(second.to, 8)
  })

  it('skips when already at tip and clears retired once-flags', async () => {
    writeHostDataUpgradeVersion(HOST_DATA_UPGRADE_VERSION)
    hostStorageSet('sepzok.apps.migratedLegacyPresetOrigin.v1', '1')
    hostStorageSet('sepzok.apps.migratedHostCapRequests.v1', '1')
    await bootMemoryTreeForTests()
    const result = await runHostDataUpgrades()
    assert.equal(result.from, 8)
    assert.equal(result.ranSteps, 0)
    assert.equal(hostStorageGet('sepzok.apps.migratedLegacyPresetOrigin.v1'), null)
    assert.equal(hostStorageGet('sepzok.apps.migratedHostCapRequests.v1'), null)
    assert.match(hostDataUpgradeVersionKey(), /\.anonymous$/)
  })

  it('continues from a mid-ladder version and drops retired mascot keys', async () => {
    writeHostDataUpgradeVersion(2)
    hostStorageSet('sepzok.mascot.id', 'popal')
    await bootMemoryTreeForTests()
    await putApp({
      id: 'app-mid',
      name: '中途',
      description: '',
      files: { 'index.html': '<p>x</p>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    const result = await runHostDataUpgrades()
    assert.equal(result.from, 2)
    assert.equal(result.ranSteps, 6)
    assert.equal(result.to, 8)
    assert.equal(hostStorageGet('sepzok.mascot.id'), null)
    assert.equal(
      (await getApp('app-mid'))?.packageKey,
      derivedUserPackageKey('app-mid'),
    )
  })
})
