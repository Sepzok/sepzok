import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from './aigcLabel.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
import {
  appIdentityKey,
  findExistingByIdentity,
  mergePackageOntoApp,
  planDedupeRemovals,
} from './appsDedupe.ts'
import { decideIncomingPackApply } from './extensibility/compare.ts'
import type { PocketApp, PocketPackage } from '../types.ts'
import { derivedUserPackageKey, toPackage } from './exportImport.ts'

function makeApp(partial: Partial<PocketApp> & { id: string; name: string }): PocketApp {
  const now = Date.now()
  return {
    description: '',
    files: { 'index.html': '<html></html>' },
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    ...partial,
  }
}

function makePkg(partial: {
  name: string
  presetId?: string
  packageKey?: string
  packageVersion?: string
}): PocketPackage {
  return {
    format: 'sepzok-app',
    version: 1,
    exportedAt: new Date().toISOString(),
    app: {
      name: partial.name,
      description: 'from pkg',
      files: { 'index.html': '<html>pkg</html>' },
      entry: 'index.html',
      messages: [],
      presetId: partial.presetId,
      packageKey: partial.packageKey,
      packageVersion: partial.packageVersion,
    },
  }
}

describe('appIdentityKey', () => {
  it('prefers packageKey over presetId', () => {
    assert.equal(
      appIdentityKey({ packageKey: 'pocket.journal', presetId: 'pocket-journal' }),
      'pk:pocket.journal',
    )
  })

  it('returns null without identity', () => {
    assert.equal(appIdentityKey({}), null)
  })
})

describe('planDedupeRemovals', () => {
  it('keeps newest of same presetId', () => {
    const removed = planDedupeRemovals([
      makeApp({
        id: 'app-old',
        name: '日记与随笔',
        presetId: 'pocket-journal',
        updatedAt: 100,
      }),
      makeApp({
        id: 'app-new',
        name: '日记与随笔',
        presetId: 'pocket-journal',
        updatedAt: 200,
      }),
      makeApp({
        id: 'app-other',
        name: '自定义',
        updatedAt: 300,
      }),
    ])
    assert.deepEqual(removed.sort(), ['app-old'])
  })

  it('does not merge same name without identity', () => {
    const removed = planDedupeRemovals([
      makeApp({ id: 'a1', name: '日记与随笔', updatedAt: 1 }),
      makeApp({ id: 'a2', name: '日记与随笔', updatedAt: 2 }),
    ])
    assert.deepEqual(removed, [])
  })
})

describe('findExistingByIdentity', () => {
  it('matches packageKey', () => {
    const apps = [
      makeApp({
        id: 'keep',
        name: '旧名',
        presetId: 'pocket-journal',
        packageKey: 'pocket.journal',
      }),
    ]
    const found = findExistingByIdentity(apps, {
      presetId: 'pocket-journal',
      packageKey: 'pocket.journal',
    })
    assert.equal(found?.id, 'keep')
  })

  it('matches derived sepzok.user.{id} onto a local app that never persisted packageKey', () => {
    const apps = [makeApp({ id: 'desk-1', name: '手帐' })]
    const found = findExistingByIdentity(apps, {
      packageKey: derivedUserPackageKey('desk-1'),
    })
    assert.equal(found?.id, 'desk-1')
  })

  it('prefers the unkeyed original over a leftover copy that already has the derived key', () => {
    const apps = [
      makeApp({
        id: 'copy-later',
        name: '手帐',
        packageKey: derivedUserPackageKey('desk-1'),
      }),
      makeApp({ id: 'desk-1', name: '手帐' }),
    ]
    const found = findExistingByIdentity(apps, {
      packageKey: derivedUserPackageKey('desk-1'),
    })
    assert.equal(found?.id, 'desk-1')
  })

  it('falls back to the keyed copy when the original id is gone', () => {
    const apps = [
      makeApp({
        id: 'copy-later',
        name: '手帐',
        packageKey: derivedUserPackageKey('desk-1'),
      }),
    ]
    const found = findExistingByIdentity(apps, {
      packageKey: derivedUserPackageKey('desk-1'),
    })
    assert.equal(found?.id, 'copy-later')
  })

  it('does not treat a community or official key as a derived local id', () => {
    const apps = [makeApp({ id: 'journal', name: '日记' })]
    assert.equal(
      findExistingByIdentity(apps, { packageKey: 'pocket.journal' }),
      undefined,
    )
    assert.equal(
      findExistingByIdentity(apps, { packageKey: 'community.journal' }),
      undefined,
    )
  })

  it('does not overlay a derived key onto an app that already has another packageKey', () => {
    const apps = [
      makeApp({
        id: 'desk-1',
        name: '手帐',
        packageKey: 'community.handbook',
      }),
    ]
    assert.equal(
      findExistingByIdentity(apps, {
        packageKey: derivedUserPackageKey('desk-1'),
      }),
      undefined,
    )
  })
})

describe('mergePackageOntoApp', () => {
  it('preserves id and updates files', () => {
    const existing = makeApp({
      id: 'x',
      name: 'old',
      presetId: 'p1',
      messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
    })
    const next = mergePackageOntoApp(
      existing,
      makePkg({ name: 'new', presetId: 'p1' }),
    )
    assert.equal(next.id, 'x')
    assert.equal(next.name, 'new')
    assert.equal(next.files['index.html'], '<html>pkg</html>')
    assert.equal(next.messages.length, 1)
    assert.equal(next.restorePoint, undefined)
  })

  it('copies homeWidget from the incoming package', () => {
    const existing = makeApp({
      id: 'x',
      name: 'old',
      files: { 'index.html': '<html></html>' },
    })
    const next = mergePackageOntoApp(existing, {
      format: 'sepzok-app',
      version: 1,
      exportedAt: new Date().toISOString(),
      app: {
        name: 'new',
        description: '',
        files: {
          'index.html': '<html>pkg</html>',
          'widget.html': '<!doctype html><html></html>',
        },
        entry: 'index.html',
        messages: [],
        homeWidget: { entry: 'widget.html', size: 's' },
      },
    })
    assert.deepEqual(next.homeWidget, { entry: 'widget.html', size: 's' })
  })

  it('copies quickActions from the incoming package', () => {
    const existing = makeApp({
      id: 'x',
      name: 'old',
    })
    const next = mergePackageOntoApp(existing, {
      format: 'sepzok-app',
      version: 1,
      exportedAt: new Date().toISOString(),
      app: {
        name: 'new',
        description: '',
        files: { 'index.html': '<html>pkg</html>' },
        entry: 'index.html',
        messages: [],
        quickActions: [
          {
            id: 'compose',
            label: '按描述编曲',
            description: '用 arguments.text 按这句话编一首',
          },
        ],
      },
    })
    assert.equal(next.quickActions?.length, 1)
    assert.equal(next.quickActions?.[0].id, 'compose')
    assert.equal(next.quickActions?.[0].label, '按描述编曲')
  })

  it('does not keep a previous restore point on merge', () => {
    const existing = makeApp({
      id: 'x',
      name: 'old',
      restorePoint: {
        createdAt: 1,
        files: { 'index.html': 'older' },
        entry: 'index.html',
        appStorage: { k: 'v' },
      },
    })
    const next = mergePackageOntoApp(existing, makePkg({ name: 'new' }))
    assert.equal(next.restorePoint, undefined)
  })

  it('copies category createPrompt and appSpec from the incoming package', () => {
    const existing = makeApp({
      id: 'x',
      name: 'old',
    })
    const next = mergePackageOntoApp(existing, {
      format: 'sepzok-app',
      version: 1,
      exportedAt: new Date().toISOString(),
      app: {
        name: 'new',
        description: '',
        files: { 'index.html': '<html>pkg</html>' },
        entry: 'index.html',
        messages: [],
        category: '工具',
        createPrompt: '做一个记花销',
        appSpec: {
          purpose: '记花销',
          name: '记一笔',
        },
      },
    })
    assert.equal(next.category, '工具')
    assert.equal(next.createPrompt, '做一个记花销')
    assert.equal(next.appSpec?.purpose, '记花销')
  })

  it('backfills sepzok-llm when upgraded files call sepzok.ai', () => {
    const existing = makeApp({
      id: 'x',
      name: 'old',
      packageKey: 'sepzok.ai-chat',
    })
    const next = mergePackageOntoApp(existing, {
      format: 'sepzok-app',
      version: 1,
      exportedAt: new Date().toISOString(),
      app: {
        name: 'AI 对话',
        description: '',
        files: { 'main.js': 'sepzok.ai.chatStream({ messages: [] })' },
        entry: 'index.html',
        messages: [],
        packageKey: 'sepzok.ai-chat',
      },
    })
    assert.equal(
      next.requestedCapabilities?.some((r) => r.connectionId === 'sepzok-llm'),
      true,
    )
  })
})

describe('export package identity', () => {
  it('fills packageKey and packageVersion when missing', () => {
    const pkg = toPackage(
      makeApp({ id: 'app-xyz', name: '手帐' }),
    )
    assert.equal(pkg.app.packageKey, derivedUserPackageKey('app-xyz'))
    assert.equal(pkg.app.packageVersion, '1.0.0')
  })
})

describe('install version apply', () => {
  it('refuses a stale package onto the same identity', () => {
    assert.equal(
      decideIncomingPackApply('1.2.0', makePkg({
        name: 'old',
        packageKey: 'community.demo',
        packageVersion: '1.1.0',
      }).app.packageVersion),
      'version_stale',
    )
  })
})
