import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { getApp, putApp, resetRestorePointPeelForTests } from '../db.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from '../durableStore/runtime.ts'
import { ANONYMOUS_WORKSPACE_ID, writeAppliedWorkspaceId } from '../workspace/id.ts'
import type { PocketApp } from '../../types.ts'
import { rewriteLegacyOfficialTemplateIds } from './steps.ts'

const TABLE = [
  { kind: 'officialTemplate', from: 'test-old-skin', to: 'test-new-skin' },
  { kind: 'hostPlugin', from: 'test-old-plugin', to: 'test-new-plugin' },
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

function appWith(id: string, origin: PocketApp['origin']): PocketApp {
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
    origin,
  }
}

describe('legacy official template ids', () => {
  it('rewrites every origin that stores a templateId, once', async () => {
    await bootMemoryTreeForTests()
    await putApp(
      appWith('app-copy', {
        type: 'official-copy',
        templateId: 'test-old-skin',
        templateVersion: '1',
        copiedAt: 1,
      }),
    )
    await putApp(
      appWith('app-trial', {
        type: 'official-trial',
        templateId: 'test-old-skin',
        templateVersion: '1',
        source: 'builtin',
        createdAt: 1,
        expiresAt: 2,
      }),
    )
    await putApp(appWith('app-legacy', { type: 'legacy-preset', templateId: 'test-old-skin' }))
    await putApp(
      appWith('app-other', {
        type: 'official-copy',
        templateId: 'test-other',
        templateVersion: '1',
        copiedAt: 1,
      }),
    )

    const first = await rewriteLegacyOfficialTemplateIds(TABLE)
    assert.equal(first.dirty, true)
    assert.equal((await getApp('app-copy'))?.origin?.type, 'official-copy')
    assert.equal((await getApp('app-copy'))?.origin?.templateId, 'test-new-skin')
    assert.equal((await getApp('app-trial'))?.origin?.templateId, 'test-new-skin')
    assert.equal((await getApp('app-legacy'))?.origin?.templateId, 'test-new-skin')
    assert.equal((await getApp('app-other'))?.origin?.templateId, 'test-other')

    const second = await rewriteLegacyOfficialTemplateIds(TABLE)
    assert.equal(second.dirty, false)
  })

  it('reports dirty=false when nothing matches or the table has no template rows', async () => {
    await bootMemoryTreeForTests()
    await putApp(
      appWith('app-none', {
        type: 'official-copy',
        templateId: 'test-new-skin',
        templateVersion: '1',
        copiedAt: 1,
      }),
    )
    assert.equal((await rewriteLegacyOfficialTemplateIds(TABLE)).dirty, false)
    assert.equal(
      (
        await rewriteLegacyOfficialTemplateIds([
          { kind: 'hostPlugin', from: 'test-old-skin', to: 'test-new-skin' },
        ])
      ).dirty,
      false,
    )
    assert.equal((await getApp('app-none'))?.origin?.templateId, 'test-new-skin')
  })
})
