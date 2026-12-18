import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  getUserSkinRecord,
  listUserSkinRecords,
  putUserSkinRecord,
  resetRestorePointPeelForTests,
} from '../db.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from '../durableStore/runtime.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { SKIN_FOUC_KEY, SKIN_STORAGE_KEY } from '../skin.ts'
import { ANONYMOUS_WORKSPACE_ID, writeAppliedWorkspaceId } from '../workspace/id.ts'
import type { UserSkinRecord } from '../../types.ts'
import { rewriteLegacyUserSkinIds } from './steps.ts'

const TABLE = [
  { kind: 'userSkin', from: 'user_test_old', to: 'user_test_new' },
  { kind: 'officialTemplate', from: 'test-old-tpl', to: 'test-new-tpl' },
]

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

function skin(id: string, label = id): UserSkinRecord {
  return {
    id,
    label,
    description: '',
    colorScheme: 'light',
    themeColor: '#ffffff',
    hostTokens: { '--color-bg': '#ffffff' },
    homeAppId: `pocket-home-${id}`,
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('legacy user skin ids', () => {
  it('renames the record, selected skin and first-paint cache, once', async () => {
    await bootMemoryTreeForTests()
    await putUserSkinRecord(skin('user_test_old', 'old-label'))
    hostStorageSet(SKIN_STORAGE_KEY, 'user_test_old')
    hostStorageSet(
      SKIN_FOUC_KEY,
      JSON.stringify({ id: 'user_test_old', colorScheme: 'light', themeColor: '#fff' }),
    )

    const first = await rewriteLegacyUserSkinIds(TABLE)
    assert.equal(first.dirty, true)
    assert.equal(await getUserSkinRecord('user_test_old'), undefined)
    const moved = await getUserSkinRecord('user_test_new')
    assert.equal(moved?.label, 'old-label')
    assert.equal(moved?.homeAppId, 'pocket-home-user_test_old')
    assert.equal(hostStorageGet(SKIN_STORAGE_KEY), 'user_test_new')
    assert.equal(JSON.parse(hostStorageGet(SKIN_FOUC_KEY)!).id, 'user_test_new')
    assert.equal(JSON.parse(hostStorageGet(SKIN_FOUC_KEY)!).themeColor, '#fff')

    const second = await rewriteLegacyUserSkinIds(TABLE)
    assert.equal(second.dirty, false)
  })

  it('keeps an existing new-id record and drops the legacy duplicate', async () => {
    await bootMemoryTreeForTests()
    await putUserSkinRecord(skin('user_test_old', 'legacy'))
    await putUserSkinRecord(skin('user_test_new', 'current'))

    assert.equal((await rewriteLegacyUserSkinIds(TABLE)).dirty, true)
    const rows = await listUserSkinRecords()
    assert.deepEqual(
      rows.map((r) => r.id),
      ['user_test_new'],
    )
    assert.equal((await getUserSkinRecord('user_test_new'))?.label, 'current')
  })

  it('reports dirty=false when nothing matches or the table has no userSkin rows', async () => {
    await bootMemoryTreeForTests()
    await putUserSkinRecord(skin('user_test_new'))
    hostStorageSet(SKIN_STORAGE_KEY, 'user_test_new')

    assert.equal((await rewriteLegacyUserSkinIds(TABLE)).dirty, false)
    assert.equal(
      (
        await rewriteLegacyUserSkinIds([
          { kind: 'officialTemplate', from: 'user_test_old', to: 'user_test_new' },
        ])
      ).dirty,
      false,
    )
    assert.equal(hostStorageGet(SKIN_STORAGE_KEY), 'user_test_new')
    assert.equal((await getUserSkinRecord('user_test_new'))?.label, 'user_test_new')
  })
})
