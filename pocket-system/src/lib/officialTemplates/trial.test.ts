import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import type { PocketApp } from '../../types.ts'
import {
  TRIAL_SKIP_OPEN_CONFIRM_KEY,
  TRIAL_TTL_MS,
  TRIAL_WARN_MS,
  buildTrialAppFromResolved,
  draftTrialFromBuiltin,
  excludeTrialApps,
  isTrialApp,
  isTrialExpired,
  isTrialNearExpiry,
  loadSkipOpenTrialConfirm,
  renewTrialApp,
  resetTrialToCodeVersion,
  resetTrialsToCodeVersion,
  saveSkipOpenTrialConfirm,
  shouldSkipTrialOpenConfirm,
  trialNeedsCloudRefresh,
  trialAppId,
  trialExpiryFrom,
  trialOpenConfirmBodyKey,
  trialTemplateIdFromApp,
} from './trial.ts'
import { getOfficialTemplate } from './catalog.ts'
import { domainLabel } from './domainLabel.ts'
import type { OfficialTemplateMeta } from './types.ts'
// Registers demo package loaders used by draftTrialFromBuiltin / resolve.
import './demoPresets.ts'

function meta(
  partial: Partial<OfficialTemplateMeta> & { id: string },
): OfficialTemplateMeta {
  return {
    name: partial.name || partial.id,
    description: '',
    kind: 'app',
    tier: 'standard',
    source: 'builtin',
    domain: 'platform',
    status: 'ready',
    version: '1.0.0',
    studioReference: true,
    ...partial,
  }
}

describe('trial ids and origin helpers', () => {
  it('trialAppId is stable per template', () => {
    assert.equal(trialAppId('demo-remind'), 'trial__demo-remind')
    assert.equal(trialAppId('today-workbench'), 'trial__today-workbench')
  })

  it('isTrialApp detects origin and id prefix', () => {
    assert.equal(isTrialApp(null), false)
    assert.equal(
      isTrialApp({
        id: 'app-x',
        origin: {
          type: 'official-copy',
          templateId: 'x',
          templateVersion: '1',
          copiedAt: 1,
        },
      }),
      false,
    )
    assert.equal(
      isTrialApp({
        id: 'trial__x',
        origin: {
          type: 'official-trial',
          templateId: 'x',
          templateVersion: '1',
          source: 'builtin',
          createdAt: 1,
          expiresAt: 2,
        },
      }),
      true,
    )
    assert.equal(isTrialApp({ id: 'trial__orphan', origin: undefined }), true)
  })

  it('buildTrialAppFromResolved uses stable id and trial origin', () => {
    const now = 1_700_000_000_000
    const m = meta({ id: 'demo-remind', version: '2.0.0' })
    const app = buildTrialAppFromResolved(
      {
        meta: m,
        files: { 'index.html': '<html></html>' },
        entry: 'index.html',
        name: '提醒演示',
        description: 'd',
      },
      now,
    )
    assert.equal(app.id, 'trial__demo-remind')
    assert.equal(app.origin?.type, 'official-trial')
    if (app.origin?.type === 'official-trial') {
      assert.equal(app.origin.templateId, 'demo-remind')
      assert.equal(app.origin.expiresAt, now + TRIAL_TTL_MS)
      assert.equal(app.origin.source, 'builtin')
    }
    assert.deepEqual(app.messages, [])
  })

  it('renewTrialApp slides expiresAt', () => {
    const created = 1_700_000_000_000
    const app = buildTrialAppFromResolved(
      {
        meta: meta({ id: 'demo-alert' }),
        files: { 'index.html': '<html></html>' },
        entry: 'index.html',
        name: 'a',
        description: '',
      },
      created,
    )
    const later = created + 3 * 24 * 60 * 60 * 1000
    const next = renewTrialApp(app, later)
    assert.ok(next.origin?.type === 'official-trial')
    if (next.origin?.type === 'official-trial') {
      assert.equal(next.origin.expiresAt, later + TRIAL_TTL_MS)
      assert.equal(next.origin.createdAt, created)
    }
  })

  it('expiry helpers', () => {
    const now = 1_000_000
    assert.equal(trialExpiryFrom(now), now + TRIAL_TTL_MS)
    assert.equal(
      isTrialExpired(
        {
          type: 'official-trial',
          templateId: 'x',
          templateVersion: '1',
          source: 'builtin',
          createdAt: 1,
          expiresAt: now,
        },
        now,
      ),
      true,
    )
    assert.equal(isTrialNearExpiry(now + TRIAL_WARN_MS - 1, now), true)
    assert.equal(isTrialNearExpiry(now + TRIAL_WARN_MS + 1, now), false)
  })

  it('draftTrialFromBuiltin builds without requiring prior IDB row', () => {
    const draft = draftTrialFromBuiltin('demo-remind')
    assert.equal(draft.id, 'trial__demo-remind')
    assert.equal(draft.origin?.type, 'official-trial')
    assert.ok(draft.files && Object.keys(draft.files).length > 0)
  })

  it('excludeTrialApps drops trials from mine lists', () => {
    const keep: PocketApp = {
      id: 'app-keep',
      name: 'Keep',
      description: '',
      files: { 'index.html': '<html></html>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      origin: {
        type: 'official-copy',
        templateId: 'demo-remind',
        templateVersion: '1',
        copiedAt: 1,
      },
    }
    const trial = buildTrialAppFromResolved({
      meta: meta({ id: 'demo-remind' }),
      files: { 'index.html': '<html></html>' },
      entry: 'index.html',
      name: 't',
      description: '',
    })
    assert.deepEqual(
      excludeTrialApps([keep, trial]).map((a) => a.id),
      ['app-keep'],
    )
  })

  it('trialTemplateIdFromApp prefers origin then trial__ prefix', () => {
    assert.equal(
      trialTemplateIdFromApp({
        id: 'trial__demo-remind',
        origin: {
          type: 'official-trial',
          templateId: 'demo-remind',
          templateVersion: '1.0.0',
          source: 'builtin',
          createdAt: 1,
          expiresAt: 2,
        },
      }),
      'demo-remind',
    )
    assert.equal(
      trialTemplateIdFromApp({ id: 'trial__orphan-x', origin: undefined }),
      'orphan-x',
    )
    assert.equal(trialTemplateIdFromApp({ id: 'app-x', origin: undefined }), '')
  })
})

describe('resetTrialsToCodeVersion', () => {
  it('rebuilds builtin trials to current code files and removes unresolvable', async () => {
    const createdAt = 1_700_000_000_000
    const stale: PocketApp = {
      id: 'trial__demo-remind',
      name: 'stale',
      description: '',
      files: { 'index.html': '<html>OLD</html>' },
      entry: 'index.html',
      messages: [{ id: 'm1', role: 'user', content: 'keep-out', createdAt }],
      createdAt,
      updatedAt: createdAt,
      role: 'app',
      origin: {
        type: 'official-trial',
        templateId: 'demo-remind',
        templateVersion: '1.0.0',
        source: 'builtin',
        createdAt,
        expiresAt: createdAt + TRIAL_TTL_MS,
      },
    }
    const orphan: PocketApp = {
      id: 'trial__no-such-template-zzz',
      name: 'gone',
      description: '',
      files: { 'index.html': '<html>orphan</html>' },
      entry: 'index.html',
      messages: [],
      createdAt,
      updatedAt: createdAt,
      role: 'app',
      origin: {
        type: 'official-trial',
        templateId: 'no-such-template-zzz',
        templateVersion: '1.0.0',
        source: 'cloud',
        createdAt,
        expiresAt: createdAt + TRIAL_TTL_MS,
      },
    }
    const store = new Map<string, PocketApp>([
      [stale.id, stale],
      [orphan.id, orphan],
    ])
    const now = createdAt + 60_000
    const result = await resetTrialsToCodeVersion(now, {
      list: async () => [...store.values()],
      put: async (app) => {
        store.set(app.id, app)
      },
      remove: async (id) => {
        store.delete(id)
      },
    })

    assert.equal(result.reset, 1)
    assert.equal(result.removed, 1)
    assert.equal(result.skipped, 0)
    assert.equal(store.has(orphan.id), false)
    const next = store.get(stale.id)
    assert.ok(next)
    assert.notEqual(next!.files['index.html'], '<html>OLD</html>')
    assert.ok(
      (next!.files['index.html'] || '').includes('html') ||
        Object.keys(next!.files).length > 0,
    )
    assert.deepEqual(next!.messages, [])
    assert.equal(next!.createdAt, createdAt)
    assert.ok(next!.origin?.type === 'official-trial')
    if (next!.origin?.type === 'official-trial') {
      assert.equal(next!.origin.createdAt, createdAt)
      assert.equal(next!.origin.expiresAt, now + TRIAL_TTL_MS)
      const catalogVer = getOfficialTemplate('demo-remind')?.version
      assert.equal(next!.origin.templateVersion, catalogVer)
    }
  })

  it('redownloads cloud trials and keeps them when download fails', async () => {
    const createdAt = 1_700_000_000_000
    const ledger: PocketApp = {
      id: 'trial__sepzok-ledger',
      name: 'stale-ledger',
      description: '',
      files: { 'index.html': '<html>OLD-LEDGER</html>' },
      entry: 'index.html',
      messages: [],
      createdAt,
      updatedAt: createdAt,
      role: 'app',
      origin: {
        type: 'official-trial',
        templateId: 'pocket-ledger',
        templateVersion: '1.0.0',
        source: 'cloud',
        createdAt,
        expiresAt: createdAt + TRIAL_TTL_MS,
      },
    }
    const store = new Map<string, PocketApp>([[ledger.id, ledger]])
    const now = createdAt + 60_000
    const raw = JSON.stringify({
      format: 'sepzok-app',
      version: 1,
      app: {
        name: '记账',
        description: 'fresh',
        files: { 'index.html': '<html>NEW-LEDGER</html>' },
        entry: 'index.html',
      },
    })
    const ok = await resetTrialsToCodeVersion(now, {
      list: async () => [...store.values()],
      put: async (app) => {
        store.set(app.id, app)
      },
      remove: async (id) => {
        store.delete(id)
      },
      downloadCloud: async () => raw,
    })
    assert.equal(ok.reset, 1)
    assert.equal(ok.removed, 0)
    assert.equal(ok.skipped, 0)
    assert.match(store.get(ledger.id)!.files['index.html'] || '', /NEW-LEDGER/)

    store.set(ledger.id, ledger)
    const fail = await resetTrialsToCodeVersion(now, {
      list: async () => [...store.values()],
      put: async (app) => {
        store.set(app.id, app)
      },
      remove: async (id) => {
        store.delete(id)
      },
      downloadCloud: async () => {
        throw new Error('offline')
      },
    })
    assert.equal(fail.reset, 0)
    assert.equal(fail.removed, 0)
    assert.equal(fail.skipped, 1)
    assert.equal(store.get(ledger.id)!.files['index.html'], '<html>OLD-LEDGER</html>')
  })
})

describe('resetTrialToCodeVersion', () => {
  it('rebuilds one builtin trial and clears its storage', async () => {
    const createdAt = 1_700_000_000_000
    const stale: PocketApp = {
      id: 'trial__demo-remind',
      name: 'stale',
      description: '',
      files: { 'index.html': '<html>OLD</html>' },
      entry: 'index.html',
      messages: [{ id: 'm1', role: 'user', content: 'keep-out', createdAt }],
      createdAt,
      updatedAt: createdAt,
      role: 'app',
      origin: {
        type: 'official-trial',
        templateId: 'demo-remind',
        templateVersion: '1.0.0',
        source: 'builtin',
        createdAt,
        expiresAt: createdAt + TRIAL_TTL_MS,
      },
    }
    const other: PocketApp = {
      ...stale,
      id: 'trial__demo-share',
      name: 'other',
      files: { 'index.html': '<html>OTHER</html>' },
      origin: {
        type: 'official-trial',
        templateId: 'demo-share',
        templateVersion: '1.0.0',
        source: 'builtin',
        createdAt,
        expiresAt: createdAt + TRIAL_TTL_MS,
      },
    }
    const store = new Map<string, PocketApp>([
      [stale.id, stale],
      [other.id, other],
    ])
    const cleared: string[] = []
    const now = createdAt + 60_000
    const io = {
      list: async () => [...store.values()],
      put: async (app: PocketApp) => {
        store.set(app.id, app)
      },
      remove: async (id: string) => {
        store.delete(id)
      },
      clearStorage: async (id: string) => {
        cleared.push(id)
      },
    }
    const none = await resetTrialToCodeVersion('no-such-trial', now, io)
    assert.equal(none, 'none')
    assert.equal(cleared.length, 0)
    assert.equal(store.get(other.id)!.files['index.html'], '<html>OTHER</html>')

    const result = await resetTrialToCodeVersion('demo-remind', now, io)
    assert.equal(result, 'reset')
    assert.deepEqual(cleared, ['trial__demo-remind'])
    const next = store.get(stale.id)
    assert.ok(next)
    assert.notEqual(next!.files['index.html'], '<html>OLD</html>')
    assert.deepEqual(next!.messages, [])
    assert.equal(store.get(other.id)!.files['index.html'], '<html>OTHER</html>')
  })

  it('skips one cloud trial when download fails', async () => {
    const createdAt = 1_700_000_000_000
    const ledger: PocketApp = {
      id: 'trial__sepzok-ledger',
      name: 'stale-ledger',
      description: '',
      files: { 'index.html': '<html>OLD-LEDGER</html>' },
      entry: 'index.html',
      messages: [],
      createdAt,
      updatedAt: createdAt,
      role: 'app',
      origin: {
        type: 'official-trial',
        templateId: 'pocket-ledger',
        templateVersion: '1.0.0',
        source: 'cloud',
        createdAt,
        expiresAt: createdAt + TRIAL_TTL_MS,
      },
    }
    const store = new Map<string, PocketApp>([[ledger.id, ledger]])
    const now = createdAt + 60_000
    const skipped = await resetTrialToCodeVersion('pocket-ledger', now, {
      list: async () => [...store.values()],
      put: async (app) => {
        store.set(app.id, app)
      },
      remove: async (id) => {
        store.delete(id)
      },
      downloadCloud: async () => {
        throw new Error('offline')
      },
    })
    assert.equal(skipped, 'skipped')
    assert.equal(store.get(ledger.id)!.files['index.html'], '<html>OLD-LEDGER</html>')
  })
})

describe('trialNeedsCloudRefresh', () => {
  it('requires download for missing or stale cloud trials only', () => {
    const meta = { source: 'cloud' as const, version: '2.0.0' }
    assert.equal(trialNeedsCloudRefresh(null, meta), true)
    const fresh: PocketApp = {
      id: 'trial__sepzok-ledger',
      name: '记账',
      description: '',
      files: { 'index.html': '<html></html>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      origin: {
        type: 'official-trial',
        templateId: 'pocket-ledger',
        templateVersion: '2.0.0',
        source: 'cloud',
        createdAt: 1,
        expiresAt: 2,
      },
    }
    assert.equal(trialNeedsCloudRefresh(fresh, meta), false)
    const trialOrigin = fresh.origin
    if (trialOrigin?.type !== 'official-trial') {
      throw new Error('expected official trial')
    }
    assert.equal(
      trialNeedsCloudRefresh(
        {
          ...fresh,
          origin: { ...trialOrigin, templateVersion: '1.0.0' },
        },
        meta,
      ),
      true,
    )
    assert.equal(
      trialNeedsCloudRefresh(fresh, { source: 'builtin', version: '1.1.0' }),
      false,
    )
  })
})

describe('domainLabel', () => {
  it('maps platform and createGuide categories', () => {
    setLocaleForTests('zh-CN')
    assert.equal(domainLabel('platform'), '平台')
    assert.equal(domainLabel('ai'), 'AI')
    assert.equal(domainLabel('slm'), '本机短答')
    assert.equal(domainLabel('speech'), '语音')
    assert.equal(domainLabel('notify'), '提醒')
    assert.equal(domainLabel('host'), '能力')
    assert.equal(domainLabel('boardGames'), '游戏')
    assert.equal(domainLabel('home'), '布局')
    assert.equal(domainLabel('example'), '示例')
    setLocaleForTests('en')
    assert.equal(domainLabel('platform'), 'Platform')
    assert.equal(domainLabel('example'), 'Example')
    assert.equal(domainLabel('speech'), 'Speech')
    assert.equal(domainLabel('device'), 'Display')
    assert.equal(domainLabel('boardGames'), 'Games')
    assert.equal(domainLabel('skin'), 'Look')
  })
})

const skipStore = new Map<string, string>()
const skipLocalStorageMock = {
  getItem(key: string) {
    return skipStore.has(key) ? skipStore.get(key)! : null
  },
  setItem(key: string, value: string) {
    skipStore.set(key, String(value))
  },
  removeItem(key: string) {
    skipStore.delete(key)
  },
}

describe('trial open confirm preference', () => {
  afterEach(() => {
    skipStore.clear()
  })

  function installStorage() {
    Object.defineProperty(globalThis, 'localStorage', {
      value: skipLocalStorageMock,
      configurable: true,
    })
  }

  it('defaults to false and saves as 1', () => {
    installStorage()
    assert.equal(loadSkipOpenTrialConfirm(), false)
    assert.equal(saveSkipOpenTrialConfirm(true), true)
    assert.equal(skipStore.get(TRIAL_SKIP_OPEN_CONFIRM_KEY), '1')
    assert.equal(loadSkipOpenTrialConfirm(), true)
  })

  it('clears key when off', () => {
    installStorage()
    assert.equal(saveSkipOpenTrialConfirm(true), true)
    assert.equal(saveSkipOpenTrialConfirm(false), true)
    assert.equal(skipStore.has(TRIAL_SKIP_OPEN_CONFIRM_KEY), false)
    assert.equal(loadSkipOpenTrialConfirm(), false)
  })

  it('skips open confirm when preference is set', () => {
    installStorage()
    assert.equal(saveSkipOpenTrialConfirm(true), true)
    const app = buildTrialAppFromResolved({
      meta: meta({ id: 'demo-remind' }),
      files: { 'index.html': '<html></html>' },
      entry: 'index.html',
      name: '提醒演示',
      description: '',
    })
    assert.equal(shouldSkipTrialOpenConfirm(app), true)
  })

  it('does not skip open confirm for trials without preference', () => {
    installStorage()
    const app = buildTrialAppFromResolved({
      meta: meta({ id: 'demo-remind' }),
      files: { 'index.html': '<html></html>' },
      entry: 'index.html',
      name: '提醒演示',
      description: '',
    })
    assert.equal(shouldSkipTrialOpenConfirm(app), false)
  })

  it('trialOpenConfirmBodyKey picks soon vs normal', () => {
    const now = 1_000_000
    assert.equal(
      trialOpenConfirmBodyKey(now + TRIAL_WARN_MS - 1, now),
      'library.trial.confirmOpenSoon',
    )
    assert.equal(
      trialOpenConfirmBodyKey(now + TRIAL_WARN_MS + 1, now),
      'library.trial.confirmOpen',
    )
  })

  it('non-trial apps skip open confirm (reset has no skip path)', () => {
    installStorage()
    const app: PocketApp = {
      id: 'app-keep',
      name: 'Keep',
      description: '',
      files: { 'index.html': '<html></html>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    }
    assert.equal(shouldSkipTrialOpenConfirm(app), true)
    // Reset confirm never reads skip preference — only open confirm does.
    assert.equal(loadSkipOpenTrialConfirm(), false)
  })
})
