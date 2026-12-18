import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from './aigcLabel.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
import type { PocketApp } from '../types.ts'
import {
  applyCodeRestorePoint,
  canRestoreApp,
  captureCodeRestorePoint,
  lookupIdbLeftoverApp,
  lookupRestorePreviousApp,
  lookupSessionLeftoverApp,
  leftoverHasFiles,
  shouldOfferRestoreLookup,
  isAppRestorePoint,
  omitRestorePoint,
  restoreAppToPrevious,
  shouldCaptureRestorePoint,
  swapRestorePoint,
  writeInPlaceAppUpdate,
} from './appRestorePoint.ts'
import { planAppStorageReplace } from './db.ts'
import { toPackage } from './exportImport.ts'

function makeApp(partial: Partial<PocketApp> & { id: string }): PocketApp {
  return {
    name: '记账',
    description: '旧说明',
    files: { 'index.html': 'v1' },
    entry: 'index.html',
    messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
    createdAt: 10,
    updatedAt: 20,
    category: '生活',
    packageKey: 'pocket.ledger',
    packageVersion: '1.0.0',
    origin: {
      type: 'official-copy',
      templateId: 'pocket-ledger',
      templateVersion: '1.0.0',
      copiedAt: 10,
    },
    ...partial,
  }
}

describe('shouldCaptureRestorePoint', () => {
  it('skips trials and archived apps', () => {
    assert.equal(shouldCaptureRestorePoint(makeApp({ id: 'app-1' })), true)
    assert.equal(
      shouldCaptureRestorePoint(makeApp({ id: 'trial__sepzok-ledger' })),
      false,
    )
    assert.equal(
      shouldCaptureRestorePoint(
        makeApp({
          id: 'app-1',
          origin: {
            type: 'official-trial',
            templateId: 'pocket-ledger',
            templateVersion: '1.0.0',
            source: 'builtin',
            createdAt: 1,
            expiresAt: 2,
          },
        }),
      ),
      false,
    )
    assert.equal(
      shouldCaptureRestorePoint(makeApp({ id: 'app-1', archivedAt: 9 })),
      false,
    )
    assert.equal(
      shouldCaptureRestorePoint(makeApp({ id: 'home-1', role: 'home' })),
      false,
    )
  })
})

describe('shouldOfferRestoreLookup', () => {
  it('offers restore on ordinary apps and skips home or trial', () => {
    assert.equal(shouldOfferRestoreLookup(makeApp({ id: 'app-1' })), true)
    assert.equal(
      shouldOfferRestoreLookup(makeApp({ id: 'home-1', role: 'home' })),
      false,
    )
    assert.equal(
      shouldOfferRestoreLookup(makeApp({ id: 'trial__sepzok-ledger' })),
      false,
    )
    assert.equal(
      shouldOfferRestoreLookup(makeApp({ id: 'app-1', archivedAt: 9 })),
      false,
    )
  })
})

describe('canRestoreApp', () => {
  it('is true only after a restore payload or sidecar marker is loaded', () => {
    assert.equal(
      canRestoreApp(makeApp({ id: 'app-1', restorePointAt: 50 })),
      true,
    )
    assert.equal(canRestoreApp(makeApp({ id: 'app-1' })), false)
    assert.equal(
      canRestoreApp(makeApp({ id: 'home-1', role: 'home', restorePointAt: 50 })),
      false,
    )
  })
})

describe('lookupRestorePreviousApp', () => {
  it('returns null when the sidecar is missing', async () => {
    const found = await lookupRestorePreviousApp(makeApp({ id: 'app-1' }), {
      get: async () => makeApp({ id: 'app-1' }),
    })
    assert.equal(found, null)
  })

  it('returns the loaded app when a restore point exists', async () => {
    const stored = makeApp({
      id: 'app-1',
      restorePoint: captureCodeRestorePoint(makeApp({ id: 'app-1' }), {}),
    })
    const found = await lookupRestorePreviousApp(makeApp({ id: 'app-1' }), {
      get: async () => stored,
    })
    assert.equal(found?.restorePoint?.files['index.html'], 'v1')
  })

  it('falls back to the leftover IndexedDB body when the sidecar is gone', async () => {
    const leftover = makeApp({
      id: 'app-1',
      files: { 'index.html': '<p>kept</p>' },
    })
    const found = await lookupRestorePreviousApp(makeApp({ id: 'app-1' }), {
      get: async () => makeApp({ id: 'app-1', files: {} }),
      getIdb: async () => leftover,
    })
    assert.equal(found?.files['index.html'], '<p>kept</p>')
    assert.equal(found?.restorePoint, undefined)
  })

  it('uses a peeled IDB restore point when the live IDB row has no files', async () => {
    const found = await lookupIdbLeftoverApp(makeApp({ id: 'app-1', files: {} }), {
      getIdb: async () => makeApp({ id: 'app-1', files: {} }),
      getIdbPoint: async () =>
        captureCodeRestorePoint(
          makeApp({ id: 'app-1', files: { 'index.html': 'from-point' } }),
          {},
        ),
    })
    assert.equal(found?.files['index.html'], 'from-point')
  })

  it('falls back to Session details write_file dumps', async () => {
    const found = await lookupRestorePreviousApp(makeApp({ id: 'app-1', files: {} }), {
      get: async () => makeApp({ id: 'app-1', files: {} }),
      getIdb: async () => undefined,
      listSessions: async () => [
        {
          id: 's1',
          source: 'studio',
          appId: 'app-1',
          title: '改',
          messages: [],
          status: 'completed',
          createdAt: 1,
          updatedAt: 2,
          analyzedThrough: 0,
          inspectorMessages: [
            {
              role: 'assistant',
              kind: 'tool',
              content: '写入',
              createdAt: 1,
              detail:
                '工具 write_file\n参数 {"path":"index.html","content":"<p>from-session</p>"}\n结果\n已创建',
            },
          ],
        },
      ],
    })
    assert.equal(found?.files['index.html'], '<p>from-session</p>')
  })
})

describe('lookupSessionLeftoverApp', () => {
  it('returns null when no tool dumps have file bodies', async () => {
    const found = await lookupSessionLeftoverApp(makeApp({ id: 'app-1' }), {
      get: async () => makeApp({ id: 'app-1', files: {}, messages: [] }),
      listSessions: async () => [],
    })
    assert.equal(found, null)
  })
})

describe('leftoverHasFiles', () => {
  it('is false for empty catalog stubs', () => {
    assert.equal(leftoverHasFiles(makeApp({ id: 'app-1', files: {} })), false)
    assert.equal(leftoverHasFiles(undefined), false)
  })
})

describe('planAppStorageReplace', () => {
  it('sets and removes without a clear-first wipe', () => {
    const plan = planAppStorageReplace(
      { keep: '1', gone: 'x', change: 'old' },
      { keep: '1', change: 'new', added: '2' },
    )
    assert.deepEqual(plan.sets, [
      { key: 'change', value: 'new' },
      { key: 'added', value: '2' },
    ])
    assert.deepEqual(plan.removes, ['gone'])
  })
})

describe('isAppRestorePoint', () => {
  it('rejects incomplete objects', () => {
    assert.equal(isAppRestorePoint(null), false)
    assert.equal(isAppRestorePoint({ createdAt: 1 }), false)
    assert.equal(
      isAppRestorePoint({
        createdAt: 1,
        entry: 'index.html',
        files: { 'index.html': 'v1' },
        appStorage: {},
      }),
      true,
    )
  })
})

describe('capture and swap restore point', () => {
  it('captures and restores homeWidget with the code point', () => {
    const app = makeApp({
      id: 'app-1',
      homeWidget: { entry: 'widget.html', size: 'm' },
      files: {
        'index.html': 'v1',
        'widget.html': '<!doctype html>',
      },
    })
    const point = captureCodeRestorePoint(app, {}, 50)
    assert.deepEqual(point.homeWidget, { entry: 'widget.html', size: 'm' })
    const updated: PocketApp = {
      ...app,
      files: { 'index.html': 'v2' },
      homeWidget: { entry: 'widget.html', size: 's' },
      restorePoint: point,
    }
    const rolled = applyCodeRestorePoint(updated, point)
    assert.deepEqual(rolled.homeWidget, { entry: 'widget.html', size: 'm' })
  })

  it('keeps name, chat, and category; swaps files, version, origin, and storage', () => {
    const app = makeApp({ id: 'app-1' })
    const point = captureCodeRestorePoint(app, { k: 'old' }, 50)
    const updated: PocketApp = {
      ...app,
      name: '我的记账',
      files: { 'index.html': 'v2' },
      packageVersion: '1.1.0',
      origin: {
        type: 'official-copy',
        templateId: 'pocket-ledger',
        templateVersion: '1.1.0',
        copiedAt: 10,
      },
      restorePoint: point,
      updatedAt: 80,
    }
    const { app: rolled, storageToApply } = swapRestorePoint(
      updated,
      { k: 'new' },
      90,
    )
    assert.equal(rolled.name, '我的记账')
    assert.equal(rolled.category, '生活')
    assert.deepEqual(rolled.messages, app.messages)
    assert.equal(rolled.files['index.html'], 'v1')
    assert.equal(rolled.packageVersion, '1.0.0')
    assert.equal(
      rolled.origin?.type === 'official-copy' &&
        rolled.origin.templateVersion,
      '1.0.0',
    )
    assert.deepEqual(storageToApply, { k: 'old' })
    assert.equal(rolled.restorePoint?.files['index.html'], 'v2')
    assert.deepEqual(rolled.restorePoint?.appStorage, { k: 'new' })
    assert.equal(canRestoreApp(rolled), true)
  })

  it('ping-pongs back to the newer files on a second swap', () => {
    const v1 = makeApp({ id: 'app-1' })
    const afterUpdate: PocketApp = {
      ...applyCodeRestorePoint(v1, {
        createdAt: 1,
        files: { 'index.html': 'v2' },
        entry: 'index.html',
        packageVersion: '1.1.0',
        appStorage: {},
      }),
      restorePoint: captureCodeRestorePoint(v1, { n: '1' }, 1),
    }
    const first = swapRestorePoint(afterUpdate, { n: '2' }, 2)
    const second = swapRestorePoint(first.app, first.storageToApply, 3)
    assert.equal(second.app.files['index.html'], 'v2')
    assert.deepEqual(second.storageToApply, { n: '2' })
  })

  it('omits restorePoint from export packages', () => {
    const app = makeApp({
      id: 'app-1',
      restorePoint: captureCodeRestorePoint(makeApp({ id: 'app-1' }), {
        secret: '1',
      }),
    })
    const pkg = toPackage(app)
    assert.equal('restorePoint' in pkg.app, false)
    assert.equal('restorePointAt' in pkg.app, false)
  })

  it('omits restorePoint without dropping other fields', () => {
    const app = makeApp({
      id: 'app-1',
      restorePoint: captureCodeRestorePoint(makeApp({ id: 'app-1' }), {}),
    })
    const stripped = omitRestorePoint({
      ...app,
      restorePointAt: 50,
    })
    assert.equal('restorePoint' in stripped, false)
    assert.equal('restorePointAt' in stripped, false)
    assert.equal(stripped.id, 'app-1')
    assert.equal(canRestoreApp(stripped), false)
  })
})

describe('writeInPlaceAppUpdate', () => {
  it('attaches a restore point from the existing app', async () => {
    const existing = makeApp({ id: 'app-1' })
    const next = {
      ...existing,
      files: { 'index.html': 'v2' },
      packageVersion: '1.1.0',
    }
    let put: PocketApp | null = null
    const written = await writeInPlaceAppUpdate(existing, next, {
      snapshotStorage: async () => ({ note: 'a' }),
      put: async (app) => {
        put = app
      },
    })
    assert.equal(written.files['index.html'], 'v2')
    assert.equal(written.restorePoint?.files['index.html'], 'v1')
    assert.deepEqual(written.restorePoint?.appStorage, { note: 'a' })
    assert.equal(put?.restorePoint?.packageVersion, '1.0.0')
  })

  it('does not snapshot a trial app', async () => {
    const existing = makeApp({ id: 'trial__sepzok-ledger' })
    const written = await writeInPlaceAppUpdate(
      existing,
      { ...existing, files: { 'index.html': 'v2' } },
      {
        snapshotStorage: async () => {
          throw new Error('should not snapshot trial')
        },
        put: async () => {},
      },
    )
    assert.equal('restorePoint' in written, false)
    assert.equal(written.files['index.html'], 'v2')
  })

  it('does not snapshot a home layout', async () => {
    const existing = makeApp({
      id: 'home-1',
      role: 'home',
      restorePointAt: 50,
    })
    const written = await writeInPlaceAppUpdate(
      existing,
      { ...existing, files: { 'index.html': 'v2' } },
      {
        snapshotStorage: async () => {
          throw new Error('should not snapshot home')
        },
        put: async () => {},
      },
    )
    assert.equal('restorePoint' in written, false)
    assert.equal('restorePointAt' in written, false)
  })

  it('records a previous edition beside the restore point', async () => {
    const records = new Map<
      string,
      import('./appVersions.ts').AppVersionRecord
    >()
    let index: import('./appVersions.ts').AppVersionIndex = { versions: [] }
    const versionStore: import('./appVersions.ts').AppVersionStore = {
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
    const existing = makeApp({ id: 'app-1', files: { 'index.html': 'v1' } })
    await writeInPlaceAppUpdate(
      existing,
      { ...existing, files: { 'index.html': 'v2' } },
      {
        versionStore,
        snapshotStorage: async () => ({ note: 'a' }),
        put: async () => {},
      },
    )
    assert.equal(index.versions.length, 1)
    const stored = records.get(index.versions[0].id)
    assert.equal(stored?.files['index.html'], 'v1')
  })
})

describe('restoreAppToPrevious', () => {
  it('reloads the stored app then swaps code and storage', async () => {
    const stored = makeApp({
      id: 'app-1',
      name: '库里的名字',
      files: { 'index.html': 'v2' },
      packageVersion: '1.1.0',
      restorePoint: captureCodeRestorePoint(makeApp({ id: 'app-1' }), {
        k: 'old',
      }),
    })
    let replaced: Record<string, string> | null = null
    let put: PocketApp | null = null
    const next = await restoreAppToPrevious(makeApp({ id: 'app-1' }), {
      get: async () => stored,
      snapshotStorage: async () => ({ k: 'new' }),
      replaceStorage: async (_id, storage) => {
        replaced = storage
      },
      put: async (app) => {
        put = app
      },
    })
    assert.equal(next.name, '库里的名字')
    assert.equal(next.files['index.html'], 'v1')
    assert.deepEqual(replaced, { k: 'old' })
    assert.equal(put?.restorePoint?.files['index.html'], 'v2')
  })

  it('writes leftover IndexedDB files when the live tree has no sidecar', async () => {
    const leftover = makeApp({
      id: 'app-1',
      files: { 'index.html': '<p>kept</p>', 'main.js': 'ok' },
    })
    let put: PocketApp | null = null
    const next = await restoreAppToPrevious(leftover, {
      get: async () => makeApp({ id: 'app-1', files: {}, messages: [] }),
      snapshotStorage: async () => {
        throw new Error('should not swap storage for leftover files')
      },
      put: async (app) => {
        put = app
      },
    })
    assert.equal(next.files['index.html'], '<p>kept</p>')
    assert.equal(next.files['main.js'], 'ok')
    assert.equal(put?.files['index.html'], '<p>kept</p>')
    assert.equal(next.restorePoint, undefined)
  })

  it('refuses archived, missing, or trial apps', async () => {
    await assert.rejects(
      () =>
        restoreAppToPrevious(makeApp({ id: 'app-1' }), {
          get: async () => undefined,
        }),
      /restore_point_app_missing/,
    )
    await assert.rejects(
      () =>
        restoreAppToPrevious(makeApp({ id: 'app-1' }), {
          get: async () => makeApp({ id: 'app-1', archivedAt: 1 }),
        }),
      /restore_point_archived/,
    )
    await assert.rejects(
      () =>
        restoreAppToPrevious(makeApp({ id: 'app-1' }), {
          get: async () =>
            makeApp({
              id: 'trial__x',
              restorePoint: captureCodeRestorePoint(makeApp({ id: 'trial__x' }), {}),
            }),
        }),
      /restore_point_trial/,
    )
  })
})
