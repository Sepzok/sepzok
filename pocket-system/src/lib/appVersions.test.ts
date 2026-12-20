import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyMigrationsToward,
  DATA_SCHEMA_FILE,
  DATA_SCHEMA_KEY,
  type StorageBag,
} from './appDataMigrate.ts'
import {
  APP_VERSION_FILE_CAP,
  capturePreviousVersion,
  emptyVersionIndex,
  hashAppFiles,
  pruneVersionIndex,
  pushAppVersion,
  restoreAppVersion,
  snapshotAppVersion,
  type AppVersionIndex,
  type AppVersionRecord,
  type AppVersionStore,
} from './appVersions.ts'
import type { PocketApp } from '../types.ts'

function memoryStore(seed: AppVersionIndex = emptyVersionIndex()): AppVersionStore {
  let index = seed
  const records = new Map<string, AppVersionRecord>()
  return {
    readIndex: async () => ({ versions: [...index.versions] }),
    writeIndex: async (next) => {
      index = { versions: [...next.versions] }
    },
    writeRecord: async (record) => {
      records.set(record.id, structuredClone(record))
    },
    readRecord: async (id) => {
      const hit = records.get(id)
      return hit ? structuredClone(hit) : null
    },
    deleteRecord: async (id) => {
      records.delete(id)
    },
  }
}

function app(partial: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'app-1',
    name: '记一笔',
    description: '',
    files: { 'index.html': '<p>v1</p>', 'main.js': 'var n=1' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('appVersions', () => {
  it('skips capture when files hash is unchanged', async () => {
    const files = { 'index.html': '<p>same</p>' }
    const store = memoryStore()
    const skipped = await capturePreviousVersion({
      store,
      previous: { files, entry: 'index.html' },
      nextFiles: { ...files },
      storage: {},
    })
    assert.equal(skipped, null)
  })

  it('skips capture when only the task plan or blueprint file changed', async () => {
    const store = memoryStore()
    const skipped = await capturePreviousVersion({
      store,
      previous: {
        files: {
          'index.html': '<p>v1</p>',
          'plans/1.md': '- [ ] 记下金额\n',
        },
        entry: 'index.html',
        createPlan: {
          goal: '旧计划',
          items: [
            { id: 'i1', label: '记下金额', status: 'todo' },
            { id: 'i2', label: '列出花销', status: 'todo' },
          ],
          revision: 1,
          updatedAt: 1,
        },
      },
      nextFiles: {
        'index.html': '<p>v1</p>',
        'plans/1.md': '- [x] 记下金额\n- [ ] 列出花销\n',
        'plan.md': '随手记下花销\n',
      },
      storage: {},
    })
    assert.equal(skipped, null)
  })

  it('captures a previous edition and restores files', async () => {
    const store = memoryStore()
    const previous = app()
    const nextFiles = { 'index.html': '<p>v2</p>', 'main.js': 'var n=2' }
    const meta = await capturePreviousVersion({
      store,
      previous,
      nextFiles,
      storage: { note: 'old' },
      now: 50,
    })
    assert.ok(meta)
    assert.equal(meta?.filesHash, hashAppFiles(previous.files))
    let live: PocketApp = { ...previous, files: nextFiles }
    let storage: StorageBag = { note: 'new' }
    const restored = await restoreAppVersion(live, meta!.id, {
      store,
      snapshotStorage: async () => storage,
      replaceStorage: async (_id, next) => {
        storage = next
      },
      applyData: (_files, bag) => bag,
      put: async (next) => {
        live = next
      },
    })
    assert.equal(restored.files['index.html'], '<p>v1</p>')
    assert.ok(restored.restorePoint)
    assert.equal(storage.note, 'new')
  })

  it('keeps a storage snapshot when schema changes and restores it', async () => {
    const store = memoryStore()
    const previous = app({
      files: {
        'index.html': '<p>v1</p>',
        [DATA_SCHEMA_FILE]: '{"version":1}',
      },
    })
    const nextFiles = {
      'index.html': '<p>v2</p>',
      [DATA_SCHEMA_FILE]: '{"version":2}',
      'migrations/2.js': 'void 0',
    }
    const meta = await capturePreviousVersion({
      store,
      previous,
      nextFiles,
      storage: { note: 'v1-data' },
      now: 9,
    })
    assert.equal(meta?.hasStorageSnapshot, true)
    let storage: StorageBag = { note: 'v2-data', [DATA_SCHEMA_KEY]: '2' }
    await restoreAppVersion(
      { ...previous, files: nextFiles },
      meta!.id,
      {
        store,
        snapshotStorage: async () => storage,
        replaceStorage: async (_id, next) => {
          storage = next
        },
        applyData: () => {
          throw new Error('should use snapshot')
        },
        put: async () => {},
      },
    )
    assert.equal(storage.note, 'v1-data')
  })

  it('restore without storage snapshot uses live files for down', async () => {
    const store = memoryStore()
    const liveFiles = {
      'index.html': '<p>v2</p>',
      [DATA_SCHEMA_FILE]: '{"version":2}',
      'migrations/2.js': `
;(function (root) {
  var g = root || {}
  var registry = g.APP_MIGRATIONS || (g.APP_MIGRATIONS = {})
  registry[2] = {
    up: function (s) { s.kind = 'new'; return s },
    down: function (s) { s.kind = 'old'; return s }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
`,
    }
    const record = snapshotAppVersion({
      files: {
        'index.html': '<p>v1</p>',
        [DATA_SCHEMA_FILE]: '{"version":1}',
      },
      entry: 'index.html',
      includeStorage: false,
      dataSchema: 1,
      now: 3,
    })
    await pushAppVersion(store, record)
    let storage: Record<string, string> = {
      kind: 'new',
      [DATA_SCHEMA_KEY]: '2',
    }
    await restoreAppVersion(
      app({ files: liveFiles }),
      record.id,
      {
        store,
        snapshotStorage: async () => storage,
        replaceStorage: async (_id, next) => {
          storage = next
        },
        applyData: applyMigrationsToward,
        put: async () => {},
      },
    )
    assert.equal(storage.kind, 'old')
    assert.equal(storage[DATA_SCHEMA_KEY], '1')
  })

  it('prunes file versions to 8 and storage snapshots to 3', () => {
    const versions = Array.from({ length: 10 }, (_, i) => ({
      id: `v${i}`,
      createdAt: 100 + i,
      dataSchema: 1,
      filesHash: `h${i}`,
      hasStorageSnapshot: i >= 6,
      entry: 'index.html',
    }))
    const pruned = pruneVersionIndex({ versions })
    assert.equal(pruned.index.versions.length, APP_VERSION_FILE_CAP)
    assert.equal(pruned.dropIds.length, 2)
    assert.ok(pruned.stripStorageIds.length >= 1)
    assert.equal(
      pruned.index.versions.filter((row) => row.hasStorageSnapshot).length,
      3,
    )
  })

  it('push skips duplicate hash unless labeled', async () => {
    const store = memoryStore()
    const record = snapshotAppVersion({
      files: { 'index.html': 'a' },
      entry: 'index.html',
      includeStorage: false,
      now: 1,
    })
    const first = await pushAppVersion(store, record)
    const second = await pushAppVersion(store, {
      ...record,
      id: 'other',
      createdAt: 2,
    })
    assert.equal(second.id, first.id)
    const labeled = await pushAppVersion(store, {
      ...record,
      id: 'named',
      createdAt: 3,
      label: '记一笔',
    })
    assert.equal(labeled.label, '记一笔')
    assert.equal((await store.readIndex()).versions.length, 2)
  })

  it('captures and restores the task plan and blueprint with the files', async () => {
    const store = memoryStore()
    const previous = app({
      createPlan: {
        goal: '记一笔',
        items: [
          { id: 'i1', label: '记下金额', status: 'done' },
          { id: 'i2', label: '列出花销', status: 'done' },
        ],
        revision: 2,
        updatedAt: 9,
        edition: 1,
      },
      appSpec: {
        name: '记一笔',
        purpose: '随手记下花销',
        features: ['记下金额'],
      },
    })
    const meta = await capturePreviousVersion({
      store,
      previous,
      nextFiles: { 'index.html': '<p>v2</p>', 'main.js': 'var n=2' },
      storage: {},
      now: 11,
    })
    assert.ok(meta)
    const record = await store.readRecord(meta!.id)
    assert.equal(record?.createPlan?.items?.[0]?.label, '记下金额')
    assert.equal(record?.appSpec?.purpose, '随手记下花销')
    const restored = await restoreAppVersion(
      {
        ...previous,
        files: { 'index.html': '<p>v2</p>' },
        createPlan: {
          goal: '新计划',
          items: [{ id: 'i2', label: '别的事', status: 'todo' }],
          revision: 3,
          updatedAt: 20,
          edition: 2,
        },
        appSpec: { purpose: '已经改坏了' },
      },
      meta!.id,
      {
        store,
        snapshotStorage: async () => ({}),
        replaceStorage: async () => {},
        applyData: (_files, bag) => bag,
        put: async () => {},
      },
    )
    assert.equal(restored.createPlan?.items?.[0]?.label, '记下金额')
    assert.equal(restored.appSpec?.purpose, '随手记下花销')
    assert.match(restored.files['plan.md'] || '', /随手记下花销/)
    assert.match(restored.files['plans/1.md'] || '', /记下金额/)
  })

  it('hydrates docs from restored files when the sidecar has none', async () => {
    const store = memoryStore()
    const record = snapshotAppVersion({
      files: {
        'index.html': '<p>v1</p>',
        'plan.md': '---\nname: 记一笔\n---\n\n随手记下花销\n',
        'plans/2.md':
          '---\nedition: 2\n---\n\n- [x] <!-- id:i1 done --> 记下金额\n- [x] <!-- id:i2 done --> 列出花销\n',
      },
      entry: 'index.html',
      includeStorage: false,
      now: 4,
    })
    await pushAppVersion(store, record)
    const restored = await restoreAppVersion(
      app({
        files: { 'index.html': '<p>v2</p>' },
        createPlan: {
          goal: '新计划',
          items: [{ id: 'n', label: '别的事', status: 'todo' }],
          revision: 9,
          updatedAt: 9,
        },
        appSpec: { purpose: '新蓝图' },
      }),
      record.id,
      {
        store,
        snapshotStorage: async () => ({}),
        replaceStorage: async () => {},
        applyData: (_files, bag) => bag,
        put: async () => {},
      },
    )
    assert.equal(restored.appSpec?.purpose, '随手记下花销')
    assert.ok(
      (restored.createPlan?.items || []).some((row) => row.label === '记下金额'),
    )
  })

  it('auto-labels captured versions from plan edition or sequence', async () => {
    const store = memoryStore()
    const first = await capturePreviousVersion({
      store,
      previous: app({
        createPlan: {
          goal: '第一版',
          items: [{ id: 'a', label: '首页', status: 'done' }],
          edition: 2,
          revision: 1,
          updatedAt: 1,
        },
      }),
      nextFiles: { 'index.html': '<p>v2</p>' },
      storage: {},
      now: 10,
    })
    assert.equal(first?.label, 'v2')

    const second = await capturePreviousVersion({
      store,
      previous: app({ files: { 'index.html': '<p>v2</p>' } }),
      nextFiles: { 'index.html': '<p>v3</p>' },
      storage: {},
      now: 20,
    })
    assert.equal(second?.label, 'v3')

    const custom = await capturePreviousVersion({
      store,
      previous: app({ files: { 'index.html': '<p>v3</p>' } }),
      nextFiles: { 'index.html': '<p>v4</p>' },
      storage: {},
      label: '发布前检查点',
      now: 30,
    })
    assert.equal(custom?.label, '发布前检查点')
  })

  it('restore rejects unsafe version ids without reading', async () => {
    const store = memoryStore()
    await assert.rejects(
      () =>
        restoreAppVersion(app(), '../secret', {
          store,
          snapshotStorage: async () => ({}),
          replaceStorage: async () => {},
          applyData: (_files, bag) => bag,
          put: async () => {},
        }),
      /restore_version_missing/,
    )
  })
})

it('passes restored declarations through Studio checkpoint and final save', async () => {
  const { settingsAtSave, restoredSettings } = await import('./recordSettings.ts')
  const current = app({ recordContractVersion: 1, recordDeclaration: 'managed',
    requestedCapabilities: [{ connectionId: 'sepzok-store', capabilities: ['store_read'] }] })
  const restored = app({ recordDeclaration: 'cleared', requestedCapabilities: [] })
  const draft = { ...current }
  Object.assign(draft, restoredSettings(restored))
  assert.deepEqual(settingsAtSave(current, draft), {
    recordDeclaration: 'cleared', recordContractVersion: undefined, requestedCapabilities: [],
  })
  assert.equal(settingsAtSave(current, {}).recordContractVersion, 1)
})
