import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installAndroidOssXSlot } from '../../../src/lib/capability/androidOssXSlot.ts'
import {
  __createDevHostTransportForTests,
  __resetLanTransportForTests,
  resolveLanTransport,
} from '../web/transport.ts'

function jsonOk(body: Record<string, unknown>, ok = true): Response {
  return {
    ok,
    status: ok ? 200 : 404,
    json: async () => body,
  } as Response
}

describe('resolveLanTransport', () => {
  const prevLocation = (globalThis as { location?: Location }).location
  const prevWindow = (globalThis as { window?: unknown }).window

  afterEach(() => {
    __resetLanTransportForTests()
    if (prevLocation) (globalThis as { location: Location }).location = prevLocation
    else delete (globalThis as { location?: Location }).location
    if (prevWindow) (globalThis as { window: unknown }).window = prevWindow
    else delete (globalThis as { window?: unknown }).window
  })

  it('does not fall to dev-host when Android is missing lanRpc', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      SepzokAndroid: {},
      __sepzokHostBridgeToken: 'tok',
    }
    const transport = resolveLanTransport()
    assert.equal(transport.kind, 'unavailable')
  })

  it('reuses the same dev-host instance so rooms survive across calls', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    ;(globalThis as { window: unknown }).window = {
      SepzokAndroid: undefined,
      SepzokIos: undefined,
    }
    const first = resolveLanTransport()
    const second = resolveLanTransport()
    assert.equal(first.kind, 'dev-host')
    assert.equal(first, second)
  })
})

describe('dev-host lan availability', () => {
  const origFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = origFetch
  })

  it('is unavailable when the control plane is down', async () => {
    globalThis.fetch = (async () => {
      throw new Error('offline')
    }) as typeof fetch
    assert.equal(await __createDevHostTransportForTests().isAvailable(), false)
  })

  it('is available only when /__sepzok_lan/ok returns ok', async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/__sepzok_lan/ok')) return jsonOk({ ok: true })
      throw new Error(`unexpected fetch ${url}`)
    }) as typeof fetch
    const transport = __createDevHostTransportForTests()
    assert.equal(transport.kind, 'dev-host')
    assert.equal(await transport.isAvailable(), true)
  })

  it('createRoom throws when the control plane is down', async () => {
    globalThis.fetch = (async () => {
      throw new Error('offline')
    }) as typeof fetch
    await assert.rejects(
      () =>
        __createDevHostTransportForTests().createRoom({
          appId: 'demo',
          maxPeers: 4,
        }),
      /./,
    )
  })
})

describe('native lan nearby_wifi', () => {
  afterEach(() => {
    __resetLanTransportForTests()
    delete (globalThis as { window?: unknown }).window
    ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
  })

  function installNativeLan(order: string[]) {
    const bus = new EventTarget()
    const bridge = {
      lanRpc(this: unknown, _token: string, method: string, bodyJson: string) {
        if (this !== bridge) throw new Error('must call on bridge')
        order.push(`lan:${method}`)
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { available: true },
          })
        }
        if (method === 'createRoom') {
          assert.match(bodyJson, /demo/)
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              roomId: 'r1',
              roomCode: '123456',
              joinText: 'join',
              joinPayload: {},
            },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) throw new Error('must call on bridge')
        if (pluginId !== 'host-permissions') throw new Error(pluginId)
        if (method === 'status') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              group: 'nearby_wifi',
              status: order.includes('perm-request') ? 'granted' : 'prompt',
            },
          })
        }
        assert.equal(method, 'request')
        order.push('perm-request')
        queueMicrotask(() => {
          window.dispatchEvent(
            new CustomEvent('sepzok-host-permission', {
              detail: { group: 'nearby_wifi', granted: true },
            }),
          )
        })
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { pending: true, group: 'nearby_wifi' },
        })
      },
    }
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'tok',
      SepzokAndroid: bridge,
      addEventListener: bus.addEventListener.bind(bus),
      removeEventListener: bus.removeEventListener.bind(bus),
      dispatchEvent: bus.dispatchEvent.bind(bus),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    }
    installAndroidOssXSlot()
  }

  it('createRoom requests nearby_wifi before lanRpc', async () => {
    const order: string[] = []
    installNativeLan(order)
    const transport = resolveLanTransport()
    assert.equal(transport.kind, 'android-bridge')
    await transport.createRoom({ appId: 'demo', maxPeers: 4 })
    assert.deepEqual(order, ['perm-request', 'lan:createRoom'])
  })

  it('isAvailable does not request nearby_wifi', async () => {
    const order: string[] = []
    installNativeLan(order)
    const transport = resolveLanTransport()
    assert.equal(await transport.isAvailable(), true)
    assert.deepEqual(order, ['lan:available'])
  })
})
