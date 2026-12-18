import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { getApp, putApp, resetRestorePointPeelForTests } from '../../db.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from '../../durableStore/runtime.ts'
import { ANONYMOUS_WORKSPACE_ID, writeAppliedWorkspaceId } from '../../workspace/id.ts'
import type { PocketApp } from '../../../types.ts'
import {
  rewriteLegacyConnectionIds,
  rewriteLegacyHostApiInApps,
  rewriteLegacyIdsAll,
  type LegacyIdRow,
} from './index.ts'

const TABLE: LegacyIdRow[] = [
  { kind: 'connectionId', from: 'test-old-conn', to: 'test-new-conn' },
  { kind: 'hostApi', from: 'sepzok.testoldns', to: 'sepzok.testnewns' },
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

function appWith(id: string, extra: Partial<PocketApp>): PocketApp {
  return {
    id,
    name: id,
    description: '',
    files: { 'index.html': '<p>x</p>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    role: 'app',
    ...extra,
  }
}

describe('stored apps rewrite', () => {
  it('rewrites connection ids and host API source on stored apps, then reports clean', async () => {
    await bootMemoryTreeForTests()
    await putApp(
      appWith('app-legacy', {
        files: { 'main.js': 'window.sepzok.testoldns.run()' },
        requestedCapabilities: [{ connectionId: 'test-old-conn', capabilities: ['a'] }],
      }),
    )
    await putApp(appWith('app-clean', { files: { 'main.js': 'sepzok.testnewns.run()' } }))

    assert.deepEqual(await rewriteLegacyConnectionIds(TABLE), { dirty: true })
    assert.deepEqual(await rewriteLegacyHostApiInApps(TABLE), { dirty: true })
    const legacy = await getApp('app-legacy')
    assert.equal(legacy?.files['main.js'], 'window.sepzok.testnewns.run()')
    assert.equal(legacy?.requestedCapabilities?.[0]?.connectionId, 'test-new-conn')

    assert.deepEqual(await rewriteLegacyIdsAll(TABLE), { dirty: false })
  })
})
