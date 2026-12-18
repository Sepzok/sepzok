import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { packageToApp } from '../../exportImport.ts'
import { hostStorageGet, hostStorageSet } from '../../hostStorage.ts'
import { ANONYMOUS_WORKSPACE_ID, writeAppliedWorkspaceId } from '../../workspace/id.ts'
import {
  rewriteHostPluginPrefsRaw,
  rewriteLegacyHostApiFiles,
  rewriteLegacyHostApiSource,
  rewriteLegacyHostPluginIds,
  rewriteLegacyRequestedCapabilities,
  type LegacyIdRow,
} from './index.ts'

const PREFS_KEY = 'sepzok.hostPluginPrefs.v1'

const TABLE: LegacyIdRow[] = [
  { kind: 'hostPlugin', from: 'test-old-plugin', to: 'test-new-plugin' },
  { kind: 'connectionId', from: 'test-old-conn', to: 'test-new-conn' },
  { kind: 'hostApi', from: 'sepzok.testoldns', to: 'sepzok.testnewns' },
  { kind: 'hostApi', from: 'pocket.testoldns', to: 'sepzok.testnewns' },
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
})

describe('hostApi source rewrite', () => {
  it('rewrites whole dotted names only, with both legacy prefixes', () => {
    const src =
      'window.sepzok.testoldns.run(); sepzok.testoldns.run(1);\n' +
      "const s = 'sepzok-testoldns'; sepzok.testoldnsX.run(); xsepzok.testoldns; " +
      'window.pocket.testoldns.go()'
    assert.equal(
      rewriteLegacyHostApiSource(src, TABLE),
      'window.sepzok.testnewns.run(); sepzok.testnewns.run(1);\n' +
        "const s = 'sepzok-testoldns'; sepzok.testoldnsX.run(); xsepzok.testoldns; " +
        'window.sepzok.testnewns.go()',
    )
  })

  it('is a no-op without hostApi rows and is idempotent', () => {
    const src = 'sepzok.testoldns.run()'
    assert.equal(rewriteLegacyHostApiSource(src, [TABLE[0]!]), src)
    const once = rewriteLegacyHostApiSource(src, TABLE)
    assert.equal(rewriteLegacyHostApiSource(once, TABLE), once)
  })

  it('leaves binary asset paths untouched', () => {
    const out = rewriteLegacyHostApiFiles(
      { 'main.js': 'sepzok.testoldns.run()', 'icon.png': 'sepzok.testoldns.run()' },
      TABLE,
    )
    assert.equal(out['main.js'], 'sepzok.testnewns.run()')
    assert.equal(out['icon.png'], 'sepzok.testoldns.run()')
  })
})

describe('requested capabilities rewrite', () => {
  it('replaces connectionId on matching rows and keeps identity when nothing matches', () => {
    const before = [{ connectionId: 'test-old-conn', capabilities: ['x'], description: 'd' }]
    assert.deepEqual(rewriteLegacyRequestedCapabilities(before, TABLE), [
      { connectionId: 'test-new-conn', capabilities: ['x'], description: 'd' },
    ])
    const same = [{ connectionId: 'other', capabilities: ['x'] }]
    assert.equal(rewriteLegacyRequestedCapabilities(same, TABLE), same)
    assert.equal(rewriteLegacyRequestedCapabilities(undefined, TABLE), undefined)
  })
})

describe('host plugin prefs rewrite', () => {
  it('renames the enabled key and keeps an existing new-id value', () => {
    const renamed = rewriteHostPluginPrefsRaw(
      JSON.stringify({ enabled: { 'test-old-plugin': true, other: false } }),
      new Map([['test-old-plugin', 'test-new-plugin']]),
    )
    assert.deepEqual(JSON.parse(renamed!), {
      enabled: { 'test-new-plugin': true, other: false },
    })
    const both = rewriteHostPluginPrefsRaw(
      JSON.stringify({ enabled: { 'test-old-plugin': false, 'test-new-plugin': true } }),
      new Map([['test-old-plugin', 'test-new-plugin']]),
    )
    assert.deepEqual(JSON.parse(both!), { enabled: { 'test-new-plugin': true } })
  })

  it('returns null for no match, bad JSON, or a missing enabled map', () => {
    const map = new Map([['test-old-plugin', 'test-new-plugin']])
    assert.equal(rewriteHostPluginPrefsRaw('{"enabled":{"a":true}}', map), null)
    assert.equal(rewriteHostPluginPrefsRaw('not json', map), null)
    assert.equal(rewriteHostPluginPrefsRaw('{"x":1}', map), null)
  })

  it('step writes once and reports clean on the second run', async () => {
    hostStorageSet(PREFS_KEY, JSON.stringify({ enabled: { 'test-old-plugin': true } }))
    assert.deepEqual(await rewriteLegacyHostPluginIds(TABLE), { dirty: true })
    assert.deepEqual(JSON.parse(hostStorageGet(PREFS_KEY)!), {
      enabled: { 'test-new-plugin': true },
    })
    assert.deepEqual(await rewriteLegacyHostPluginIds(TABLE), { dirty: false })
  })
})

describe('import path', () => {
  it('packageToApp applies the host API and connection id rewrites', () => {
    const pkg = {
      format: 'sepzok-app',
      version: 1,
      app: {
        name: '导入样例',
        files: { 'main.js': 'sepzok.testoldns.run()' },
        requestedCapabilities: [{ connectionId: 'test-old-conn', capabilities: ['a'] }],
      },
    } as unknown as Parameters<typeof packageToApp>[0]
    const app = packageToApp(pkg, true, TABLE)
    assert.equal(app.files['main.js'], 'sepzok.testnewns.run()')
    assert.equal(app.requestedCapabilities?.[0]?.connectionId, 'test-new-conn')
  })
})
