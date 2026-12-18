import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { getApp, putApp, resetRestorePointPeelForTests } from '../db.ts'
import { buildEmptyApp } from './emptyApp.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from './runtime.ts'
import { derivedUserPackageKey } from '../exportImport.ts'
import { runHostDataUpgrades } from '../hostDataUpgrades/index.ts'
import { HOST_DATA_UPGRADE_VERSION } from '../hostDataUpgrades/version.ts'
import { ANONYMOUS_WORKSPACE_ID, writeAppliedWorkspaceId } from '../workspace/id.ts'
import {
  backfillUserPackageKeys,
  withDerivedPackageIdentity,
} from '../migrateUserPackageKeys.ts'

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

describe('migrateUserPackageKeys', () => {
  it('buildEmptyApp persists derived package identity', () => {
    const app = buildEmptyApp({ name: '番茄钟', hint: 'h', id: 'app-timer' })
    assert.equal(app.packageKey, derivedUserPackageKey('app-timer'))
    assert.equal(app.packageVersion, '1.0.0')
  })

  it('withDerivedPackageIdentity leaves explicit packageKey alone', () => {
    const app = buildEmptyApp({ name: '域包', hint: 'h', id: 'app-domain' })
    const stamped = { ...app, packageKey: 'notes.inbox', packageVersion: '2.0.0' }
    assert.equal(withDerivedPackageIdentity(stamped), stamped)
  })

  it('backfillUserPackageKeys writes empty packageKey', async () => {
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
    assert.equal(await backfillUserPackageKeys(), 1)
    assert.equal(
      (await getApp('app-old'))?.packageKey,
      derivedUserPackageKey('app-old'),
    )
  })

  it('host data upgrade runs packageKey step for a new workspace', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'app-a',
      name: '甲',
      description: '',
      files: { 'index.html': '<p>a</p>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    assert.equal((await runHostDataUpgrades()).dirty, true)
    writeAppliedWorkspaceId('cloud_other')
    await putApp({
      id: 'app-b',
      name: '乙',
      description: '',
      files: { 'index.html': '<p>b</p>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    const again = await runHostDataUpgrades()
    assert.equal(again.from, 0)
    assert.equal(again.ranSteps, HOST_DATA_UPGRADE_VERSION)
    assert.equal(
      (await getApp('app-b'))?.packageKey,
      derivedUserPackageKey('app-b'),
    )
  })
})
