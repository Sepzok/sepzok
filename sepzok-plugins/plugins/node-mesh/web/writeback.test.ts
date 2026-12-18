import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from '../../../src/lib/aigcLabel.ts'
import type { PocketApp } from '../../../src/types.ts'
import { EnvironmentError } from '../../../src/lib/environment/types.ts'
import { pushPackageToPeer } from '../../node-nearby/web/sync.ts'
import '../../../src/lib/replicaBridge.install.test.ts'
import '../../../src/lib/mineBridge.install.test.ts'
import { applyHostPlugin } from '../../../src/lib/capability/context.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import { hostPlugin, hostRegistration as meshHostRegistration } from './host-units/node-mesh.ts'
import {
  bindingForCloudProvider,
  bindingForPeerOrigin,
  defaultBinding,
  normalizeBinding,
  stampAppBinding,
  writebackBoundEnvironment,
  writebackPeerViaHttp,
} from './writeback.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
after(() => setAigcProviderCodeForTests(null))

registerCatalogHostPlugin(hostPlugin, meshHostRegistration)
applyHostPlugin(hostPlugin.id)

function baseApp(over: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'app-1',
    name: '笔记',
    description: '',
    files: { 'index.html': '<p>hi</p>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    packageKey: 'demo.notes',
    packageVersion: '1.0.0',
    ...over,
  }
}

describe('binding helpers', () => {
  it('defaults to local', () => {
    assert.equal(defaultBinding().envId, 'local')
  })

  it('stamps peer and cloud bindings', () => {
    const peer = stampAppBinding(
      baseApp(),
      bindingForPeerOrigin('http://192.168.1.8:8765'),
    )
    assert.match(peer.binding!.envId, /^peer:/)
    const cloud = stampAppBinding(baseApp(), bindingForCloudProvider('sepzok-official'))
    assert.equal(cloud.binding!.envId, 'cloud:sepzok-official')
  })

  it('rejects illegal binding envId', () => {
    assert.throws(() => normalizeBinding({ envId: 'weird' }))
  })
})

describe('writebackBoundEnvironment', () => {
  it('local binding only records local result', async () => {
    const r = await writebackBoundEnvironment(baseApp({ binding: { envId: 'local' } }))
    assert.equal(r.kind, 'local')
  })

  it('cloud binding throws cloud_library_retired', async () => {
    const app = stampAppBinding(baseApp(), bindingForCloudProvider())
    await assert.rejects(
      () => writebackBoundEnvironment(app, { cloudDataRows: [] }),
      (err: unknown) => err instanceof EnvironmentError && err.code === 'cloud_library_retired',
    )
  })
})

describe('pushPackageToPeer', () => {
  it('POSTs packages array', async () => {
    const prev = globalThis.fetch
    let seen: { url: string; body: string } | null = null
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seen = {
        url: String(input),
        body: String(init?.body || ''),
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }) as typeof fetch
    try {
      await pushPackageToPeer({
        pack: { package_key: 'demo.notes', name: '笔记', files: {} },
        remoteBaseUrl: 'http://peer.test',
        remoteToken: 'rp_test',
      })
      assert.ok(seen)
      assert.match(seen!.url, /\/v1\/replica\/import$/)
      assert.match(seen!.body, /"packages"/)
      assert.match(seen!.body, /demo\.notes/)
    } finally {
      globalThis.fetch = prev
    }
  })
})

describe('writebackPeerViaHttp', () => {
  it('pushes bound peer pack', async () => {
    const prev = globalThis.fetch
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ ok: true }), { status: 200 })) as typeof fetch
    try {
      const app = stampAppBinding(
        baseApp(),
        bindingForPeerOrigin('http://192.168.1.8:8765'),
      )
      const r = await writebackPeerViaHttp({
        app,
        remoteBaseUrl: 'http://192.168.1.8:8765',
        remoteToken: 'rp_x',
      })
      assert.equal(r.kind, 'peer')
    } finally {
      globalThis.fetch = prev
    }
  })
})
