import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { HOST_PLUGIN_UNITS } from '../../../../src/lib/capability/hostPlugins.assembled.ts'
import { contentDigest } from '../../../../src/lib/openApp/edition/digest.ts'
import { cachePeerAppFromPackJson } from './cacheFromPack.ts'
import { storageBagDigest } from './digest.ts'
import { isScopeCacheStorageDirty } from './dirty.ts'
import {
  isScopeCacheAppId,
  parseScopeCacheAppId,
  scopeCacheAppId,
} from './ids.ts'
import { pocketAppFromScopeCache } from './appFromCache.ts'
import {
  getScopeCache,
  listScopeCache,
  putScopeCache,
  type ScopeCacheIo,
} from './index.ts'

const nearbyUnit = HOST_PLUGIN_UNITS.find((unit) => unit.plugin.id === 'node-nearby')
if (!nearbyUnit?.registration.install) throw new Error('node.nearby host unit missing')
nearbyUnit.registration.install()

function memoryIo(): ScopeCacheIo & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    get: (k) => map.get(k) ?? null,
    set: (k, v) => {
      map.set(k, v)
    },
    remove: (k) => {
      map.delete(k)
    },
  }
}

describe('scopeCache ids', () => {
  it('builds and parses stable app ids', () => {
    const id = scopeCacheAppId('peer', 'http://192.168.1.3:48765/', 'demo.pkg')
    assert.ok(isScopeCacheAppId(id))
    assert.deepEqual(parseScopeCacheAppId(id), {
      scope: 'peer',
      peerId: 'http://192.168.1.3:48765',
      packageKey: 'demo.pkg',
    })
  })

  it('embeds cloud providerId in app id', () => {
    const id = scopeCacheAppId(
      'cloud',
      'app-1',
      'pkg.a',
      'mine:home',
    )
    assert.deepEqual(parseScopeCacheAppId(id), {
      scope: 'cloud',
      providerId: 'mine:home',
      peerId: 'app-1',
      packageKey: 'pkg.a',
    })
    const legacy = scopeCacheAppId('cloud', 'app-1', 'pkg.a')
    assert.deepEqual(parseScopeCacheAppId(legacy), {
      scope: 'cloud',
      peerId: 'app-1',
      packageKey: 'pkg.a',
    })
  })
})

describe('scopeCache store', () => {
  let io: ReturnType<typeof memoryIo>

  beforeEach(() => {
    io = memoryIo()
  })

  it('puts and lists by peer without touching listApps', () => {
    const files = { 'index.html': '<h1>hi</h1>' }
    const entry = putScopeCache(
      {
        scope: 'peer',
        peerId: 'http://a/',
        packageKey: 'pkg.a',
        name: 'A',
        description: '',
        entry: 'index.html',
        files,
        packageVersion: '1.0.0',
        contentDigest: contentDigest(files),
        syncedStorageDigest: storageBagDigest({}),
      },
      io,
    )
    assert.ok(isScopeCacheAppId(entry.appId))
    assert.equal(listScopeCache('peer', 'http://a', io).length, 1)
    assert.equal(getScopeCache('peer', 'http://a/', 'pkg.a', io)?.name, 'A')
    const app = pocketAppFromScopeCache(entry)
    assert.equal(app.id, entry.appId)
    assert.equal(app.packageKey, 'pkg.a')
  })

  it('detects dirty storage vs last sync digest', () => {
    const files = { 'index.html': 'x' }
    const entry = putScopeCache(
      {
        scope: 'cloud',
        peerId: 'cloud-id',
        packageKey: 'pkg.c',
        providerId: 'sepzok-official',
        name: 'C',
        description: '',
        entry: 'index.html',
        files,
        packageVersion: '1.0.0',
        contentDigest: contentDigest(files),
        syncedStorageDigest: storageBagDigest({ k: '1' }),
      },
      io,
    )
    assert.equal(isScopeCacheStorageDirty(entry, { k: '1' }), false)
    assert.equal(isScopeCacheStorageDirty(entry, { k: '2' }), true)
  })

  it('keeps separate cloud rows per provider for the same app id', () => {
    const files = { 'index.html': 'x' }
    const digest = contentDigest(files)
    const bag = storageBagDigest({})
    putScopeCache(
      {
        scope: 'cloud',
        peerId: 'same-app',
        packageKey: 'pkg.shared',
        providerId: 'sepzok-official',
        name: 'Official',
        description: '',
        entry: 'index.html',
        files,
        packageVersion: '1.0.0',
        contentDigest: digest,
        syncedStorageDigest: bag,
      },
      io,
    )
    putScopeCache(
      {
        scope: 'cloud',
        peerId: 'same-app',
        packageKey: 'pkg.shared',
        providerId: 'mine:home',
        name: 'Mine',
        description: '',
        entry: 'index.html',
        files,
        packageVersion: '1.0.0',
        contentDigest: digest,
        syncedStorageDigest: bag,
      },
      io,
    )
    const listed = listScopeCache('cloud', 'same-app', io)
    assert.equal(listed.length, 2)
    assert.equal(
      getScopeCache('cloud', 'same-app', 'pkg.shared', io, {
        providerId: 'sepzok-official',
      })?.name,
      'Official',
    )
    assert.equal(
      getScopeCache('cloud', 'same-app', 'pkg.shared', io, {
        providerId: 'mine:home',
      })?.name,
      'Mine',
    )
    assert.notEqual(
      getScopeCache('cloud', 'same-app', 'pkg.shared', io, {
        providerId: 'sepzok-official',
      })?.appId,
      getScopeCache('cloud', 'same-app', 'pkg.shared', io, {
        providerId: 'mine:home',
      })?.appId,
    )
  })

  it('migrates legacy cloud row when writing with providerId', () => {
    const files = { 'index.html': 'legacy' }
    const digest = contentDigest(files)
    const bag = storageBagDigest({})
    putScopeCache(
      {
        scope: 'cloud',
        peerId: 'legacy-app',
        packageKey: 'pkg.leg',
        name: 'Legacy',
        description: '',
        entry: 'index.html',
        files,
        packageVersion: '1.0.0',
        contentDigest: digest,
        syncedStorageDigest: bag,
      },
      io,
    )
    assert.equal(listScopeCache('cloud', 'legacy-app', io).length, 1)
    putScopeCache(
      {
        scope: 'cloud',
        peerId: 'legacy-app',
        packageKey: 'pkg.leg',
        providerId: 'mine:lan',
        name: 'Migrated',
        description: '',
        entry: 'index.html',
        files,
        packageVersion: '1.0.0',
        contentDigest: digest,
        syncedStorageDigest: bag,
      },
      io,
    )
    const listed = listScopeCache('cloud', 'legacy-app', io)
    assert.equal(listed.length, 1)
    assert.equal(listed[0].providerId, 'mine:lan')
    assert.equal(listed[0].name, 'Migrated')
  })

  it('cachePeerAppFromPackJson writes follow copy only', () => {
    const pack = {
      protocol: 'open-app',
      version: 1,
      package_key: 'oap.e2e.hello',
      package_version: '1.0.0',
      name: 'Hello',
      entry: 'index.html',
      files: { 'index.html': '<p>hi</p>' },
      storage: [
        {
          package_key: 'oap.e2e.hello',
          key: 'note',
          value: 'peer',
          updated_at: '2020-01-01T00:00:00.000Z',
          deleted_at: null,
          sync: 'linked',
        },
      ],
    }
    const { entry, storageBag } = cachePeerAppFromPackJson(
      {
        scope: 'peer',
        peerId: 'http://peer',
        packJson: JSON.stringify(pack),
        packageKey: 'oap.e2e.hello',
        includePeerStorage: true,
      },
      io,
    )
    assert.equal(entry.packageKey, 'oap.e2e.hello')
    assert.equal(storageBag.note, 'peer')
    assert.equal(
      getScopeCache('peer', 'http://peer', 'oap.e2e.hello', io)?.name,
      'Hello',
    )
  })
})
