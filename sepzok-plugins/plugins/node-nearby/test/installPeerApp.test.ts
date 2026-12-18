import assert from 'node:assert/strict'
import { withFakeReplicaBridge } from '../web/fakeReplicaBridge.ts'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, describe, it } from 'node:test'
import { setLocaleForTests } from '../../../src/lib/i18n/runtime.ts'
import { currentMineBridge, registerMineBridge } from '../../../src/lib/mineBridge.ts'
import { parsePackage } from '../../../src/lib/exportImport.ts'
import { parseInstallableLightAppPackage } from '../../../src/lib/openApp/parse.ts'
import {
  afterUiPaint,
  installPeerAppFromOrigin,
  installPeerAppFromPackJson,
} from '../web/installPeerApp.ts'
import { fetchPeerCatalog, pullPeerPackage } from '../web/nativeBridge.ts'

const here = dirname(fileURLToPath(import.meta.url))
const hello = readFileSync(join(here, '../../../src/lib/openApp/fixtures/oap-hello.json'), 'utf8')

before(async () => {
  setLocaleForTests('zh-CN')
  const unit = await import('../../node-mine/web/host-units/node-mine.ts')
  unit.hostRegistration.install?.()
})

after(() => {
  const bridge = currentMineBridge()
  if (bridge) registerMineBridge(bridge)()
})

describe('install peer app (Linked open path)', () => {
  it('defaults entry when peer export omits it but has index.html', () => {
    const legacy = JSON.parse(hello) as Record<string, unknown>
    delete legacy.entry
    const pkg = parseInstallableLightAppPackage(JSON.stringify(legacy), parsePackage)
    assert.equal(pkg.app.entry, 'index.html')
    assert.equal(pkg.app.packageKey, 'oap.e2e.hello')
  })

  it('afterUiPaint resolves after animation frames or timeout', async () => {
    await afterUiPaint()
  })

  it('installPeerAppFromOrigin defers sync pull so UI can paint first', async () => {
    const order: string[] = []
    order.push('start')
    const pending = installPeerAppFromOrigin(
      {
        peerOrigin: 'http://192.168.1.3:9',
        packageKey: 'oap.e2e.hello',
        includeLinkedStorage: false,
      },
      {
        listApps: async () => [],
        editionIo: { get: () => null, set: () => {} },
        pullPeerPackage: () => {
          order.push('pull')
          return { packJson: hello }
        },
        installOrUpdateFromPackage: async () => {
          order.push('install')
          return {
            app: {
              id: 'installed_peer_defer',
              name: 'OAP 验收问候',
              description: '',
              files: {},
              entry: 'index.html',
              messages: [],
              createdAt: 1,
              updatedAt: 1,
              role: 'app',
              packageKey: 'oap.e2e.hello',
            },
          }
        },
      },
    )
    order.push('scheduled')
    const result = await pending
    assert.deepEqual(order, ['start', 'scheduled', 'pull', 'install'])
    assert.equal(result.appId, 'installed_peer_defer')
    assert.equal(result.outcome, 'installed')
  })

  it('installPeerAppFromPackJson calls install and returns app id', async () => {
    let sawPkgKey = ''
    const result = await installPeerAppFromPackJson(
      {
        packJson: hello,
        packageKey: 'oap.e2e.hello',
        includeLinkedStorage: false,
      },
      {
        listApps: async () => [],
        editionIo: {
          get: () => null,
          set: () => {},
        },
        installOrUpdateFromPackage: async (pkg) => {
          sawPkgKey = pkg.app.packageKey || ''
          return {
            app: {
              id: 'installed_peer_1',
              name: pkg.app.name,
              description: '',
              files: pkg.app.files,
              entry: pkg.app.entry,
              messages: [],
              createdAt: 1,
              updatedAt: 1,
              role: 'app',
              packageKey: pkg.app.packageKey,
            },
          }
        },
      },
    )
    assert.equal(sawPkgKey, 'oap.e2e.hello')
    assert.equal(result.appId, 'installed_peer_1')
    assert.equal(result.name, 'OAP 验收问候')
    assert.equal(result.outcome, 'installed')
  })

  it('diverges when local and peer both changed', async () => {
    const ioMap = new Map<string, string>()
    const editionIo = {
      get: (k: string) => ioMap.get(k) ?? null,
      set: (k: string, v: string) => {
        ioMap.set(k, v)
      },
    }
    const localApp = {
      id: 'local_1',
      name: '本地',
      description: '',
      files: { 'index.html': '<p>local</p>', 'main.js': 'local' },
      entry: 'index.html',
      messages: [] as [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app' as const,
      packageKey: 'oap.e2e.hello',
      packageVersion: '1.0.0',
    }
    // Seed shared base then local tip
    const { commitEdition, editionFromFiles } = await import('../../../src/lib/openApp/edition/index.ts')
    const base = editionFromFiles({
      files: { 'index.html': '<p>base</p>', 'main.js': 'base' },
      packageVersion: '1.0.0',
    })
    commitEdition('oap.e2e.hello', base, editionIo)
    commitEdition(
      'oap.e2e.hello',
      editionFromFiles({
        files: localApp.files,
        packageVersion: '1.0.1',
        parents: [base.digest],
      }),
      editionIo,
    )
    const peerPack = {
      ...JSON.parse(hello),
      files: {
        'index.html': '<p>peer</p>',
        'main.js': 'peer',
        'icons/32.png': 'x',
        'icons/128.png': 'x',
        'icons/512.png': 'x',
      },
      package_version: '1.0.1',
      annex: {
        'sepzok.app': {
          edition_parents: [base.digest],
        },
      },
    }
    let installed = false
    const result = await installPeerAppFromPackJson(
      {
        packJson: JSON.stringify(peerPack),
        packageKey: 'oap.e2e.hello',
        includeLinkedStorage: false,
        peerOrigin: 'http://192.168.1.3:9',
      },
      {
        listApps: async () => [
          { ...localApp, files: {} },
        ],
        getApp: async () => localApp,
        editionIo,
        installOrUpdateFromPackage: async () => {
          installed = true
          return { app: localApp }
        },
      },
    )
    assert.equal(installed, false)
    assert.equal(result.outcome, 'diverge')
    assert.equal(result.appId, 'local_1')
  })

  it('rejects empty pack_json before install', async () => {
    await assert.rejects(
      () =>
        installPeerAppFromPackJson(
          {
            packJson: '   ',
            packageKey: 'x',
            includeLinkedStorage: false,
          },
          {
            installOrUpdateFromPackage: async () => {
              throw new Error('should not install')
            },
          },
        ),
      /桥|bridge|错误|error/i,
    )
  })

  it('pullPeerPackage throws when native returns empty pack_json', async () => {
    await withFakeReplicaBridge(
      () =>
        JSON.stringify({
          ok: true,
          status: 200,
          body: { ok: true, pack_json: '' },
        }),
      async () => {
        await assert.rejects(() =>
          pullPeerPackage({
            peerOrigin: 'http://192.168.1.3:9',
            packageKey: 'demo.notes',
            includeLinkedStorage: false,
          }),
        )
      },
    )
  })

  it('fetchPeerCatalog parses catalog icon', async () => {
    await withFakeReplicaBridge(
      () =>
        JSON.stringify({
          ok: true,
          status: 200,
          body: {
            data: [
              {
                package_key: 'demo.notes',
                name: '记事',
                exportable: true,
                icon: {
                  kind: 'catalog',
                  id: 'note',
                  color: '#111',
                  background: '#eee',
                },
              },
            ],
          },
        }),
      async () => {
        const apps = await fetchPeerCatalog('http://192.168.1.3:9')
        assert.equal(apps.length, 1)
        assert.equal(apps[0]?.icon?.id, 'note')
        assert.equal(apps[0]?.icon?.kind, 'catalog')
        assert.equal(apps[0]?.icon?.color, '#111')
      },
    )
  })
})
