import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  normalizeLibraryShelf,
  resolveLibraryOpenTarget,
  toLibraryShelf,
} from './libraryShelf.ts'
import {
  listOfficialTemplatesForChannel,
  domainsPresent,
} from './officialTemplates/channelTemplates.ts'
import { listBuiltinOfficialTemplates } from './officialTemplates/resolve.ts'
import { OFFICIAL_TEMPLATES } from './officialTemplates/catalog.ts'

describe('normalizeLibraryShelf', () => {
  it('maps new three-channel shelves', () => {
    assert.deepEqual(normalizeLibraryShelf('mine-apps'), {
      channel: 'mine',
      kind: 'apps',
    })
    assert.deepEqual(normalizeLibraryShelf('builtin-looks'), {
      channel: 'builtin',
      kind: 'looks',
    })
    assert.deepEqual(normalizeLibraryShelf('online-scenes'), {
      channel: 'online',
      kind: 'scenes',
    })
  })

  it('migrates legacy local-* and official-*', () => {
    assert.deepEqual(normalizeLibraryShelf('local-apps'), {
      channel: 'mine',
      kind: 'apps',
    })
    assert.deepEqual(normalizeLibraryShelf('official-apps'), {
      channel: 'builtin',
      kind: 'apps',
    })
    assert.deepEqual(normalizeLibraryShelf('apps'), {
      channel: 'mine',
      kind: 'apps',
    })
    assert.deepEqual(normalizeLibraryShelf('scenes'), {
      channel: 'mine',
      kind: 'scenes',
    })
  })

  it('toLibraryShelf round-trips', () => {
    assert.equal(toLibraryShelf('mine', 'apps'), 'mine-apps')
    assert.equal(toLibraryShelf('builtin', 'layouts'), 'builtin-layouts')
    assert.equal(toLibraryShelf('online', 'looks'), 'online-looks')
  })
})

describe('resolveLibraryOpenTarget', () => {
  it('sends looks / layouts / scenes to 我 → 主题', () => {
    for (const shelf of [
      'mine-looks',
      'builtin-layouts',
      'online-scenes',
      'official-looks',
      'local-layouts',
      'scenes',
    ]) {
      assert.deepEqual(resolveLibraryOpenTarget(shelf), {
        kind: 'settings',
        page: 'home-appearance',
      })
    }
  })

  it('keeps mine apps on the apps seat', () => {
    assert.deepEqual(resolveLibraryOpenTarget('mine-apps'), {
      kind: 'library',
      shelf: 'mine-apps',
    })
    assert.deepEqual(resolveLibraryOpenTarget('local-apps'), {
      kind: 'library',
      shelf: 'mine-apps',
    })
    assert.deepEqual(resolveLibraryOpenTarget('apps'), {
      kind: 'library',
      shelf: 'mine-apps',
    })
  })

  it('sends browse/install app shelves to discover', () => {
    assert.deepEqual(resolveLibraryOpenTarget('builtin-apps'), {
      kind: 'discover',
    })
    assert.deepEqual(resolveLibraryOpenTarget('online-apps'), {
      kind: 'discover',
    })
    assert.deepEqual(resolveLibraryOpenTarget('official-apps'), {
      kind: 'discover',
    })
  })
})

describe('listOfficialTemplatesForChannel', () => {
  it('keeps the human builtin shelf hidden while Studio can still list templates', () => {
    assert.deepEqual(listOfficialTemplatesForChannel({
      sourceFilter: 'builtin',
      category: 'apps',
      allowHeavy: true,
      cloudOn: false,
    }), [])
    const list = listBuiltinOfficialTemplates({ includeHeavy: true, kind: ['app', 'domain'] })
    assert.ok(list.length > 0)
    assert.ok(list.every((t) => t.source === 'builtin'))
    assert.ok(!list.some((t) => t.source === 'cloud'))
  })

  it('online with cloud off does not mix builtin', () => {
    const list = listOfficialTemplatesForChannel({
      sourceFilter: 'cloud',
      category: 'apps',
      allowHeavy: true,
      cloudOn: false,
    })
    assert.deepEqual(list, [])
  })

  it('online channel stays empty even when the official API returns apps', () => {
    const cloudOnly = OFFICIAL_TEMPLATES.filter((t) => t.source === 'cloud')
    assert.ok(cloudOnly.length > 0, 'fixture: catalog has cloud templates')
    const served = listOfficialTemplatesForChannel({
      sourceFilter: 'cloud',
      category: 'apps',
      allowHeavy: true,
      cloudOn: true,
      cloudApps: [
        {
          id: 'pocket-ledger',
          name: '记账',
          description: '',
          version: '2.0.0',
          kind: 'app',
          sha256: 'a'.repeat(64),
        },
      ],
    })
    assert.deepEqual(served, [])
  })

  it('domainsPresent lists unique domains', () => {
    const list = listBuiltinOfficialTemplates({ includeHeavy: true, kind: ['app', 'domain'] })
    const domains = domainsPresent(list)
    assert.ok(domains.includes('platform'))
    assert.equal(domains.length, new Set(domains).size)
  })

  it('builtin shelf has no consumer or heavy apps', () => {
    const list = listOfficialTemplatesForChannel({
      sourceFilter: 'builtin',
      category: 'apps',
      allowHeavy: false,
      cloudOn: false,
    })
    assert.ok(list.every((t) => t.id.startsWith('demo-')))
    assert.ok(!list.some((t) => t.id === 'webgl-lite'))
    assert.ok(!list.some((t) => t.id === 'pocket-ledger'))
    assert.ok(!list.some((t) => t.id === 'ai-chat'))
    assert.ok(!domainsPresent(list).includes('creative'))
  })

  it('online channel does not list heavy WebGL even when the API lists them', () => {
    const list = listOfficialTemplatesForChannel({
      sourceFilter: 'cloud',
      category: 'apps',
      allowHeavy: true,
      cloudOn: true,
      cloudApps: [
        {
          id: 'webgl-lite',
          name: '3D 轻量场景演示',
          description: '',
          version: '1.0.3',
          kind: 'app',
          sha256: 'b'.repeat(64),
        },
        {
          id: 'webgl-full',
          name: '3D 完整教学场景',
          description: '',
          version: '1.0.4',
          kind: 'app',
          sha256: 'c'.repeat(64),
        },
      ],
    })
    assert.deepEqual(list, [])
  })
})
