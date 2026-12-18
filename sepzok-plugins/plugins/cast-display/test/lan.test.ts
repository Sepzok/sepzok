import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  __setDisplayLanPreviewForTests,
  __setDisplayLanTransportForTests,
  isDisplayLanAvailable,
  resolveDisplayLanTransport,
  type DisplayLanTransport,
} from '../web/displayCast/lan.ts'
import { registerPluginMessages } from '../../../src/lib/i18n/pluginCatalog.ts'
import { ORAL_STATUS_PATTERN } from '../../../src/lib/i18n/oralStatusPattern.ts'
import { messages } from '../web/i18n/index.ts'
import { castDisplayZh } from '../web/i18n/zh-CN.ts'

registerPluginMessages(messages)

function mockTransport(
  partial: Partial<DisplayLanTransport>,
): DisplayLanTransport {
  return {
    kind: 'native-bridge',
    async isAvailable() {
      return true
    },
    async start() {
      return {
        lanUrl: 'http://192.168.1.8:9/display',
        loopbackUrl: 'http://127.0.0.1:9',
        port: 9,
      }
    },
    async status() {
      return { available: true, listening: true }
    },
    async stop() {
      return
    },
    ...partial,
  }
}

describe('display LAN transport', () => {
  afterEach(() => {
    __setDisplayLanTransportForTests(null)
    __setDisplayLanPreviewForTests(null)
  })

  it('is unavailable off the installed Android app', async () => {
    __setDisplayLanPreviewForTests(false)
    const prev = (globalThis as { location?: Location }).location
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    try {
      const transport = resolveDisplayLanTransport()
      assert.equal(transport.kind, 'unavailable')
      assert.equal(await transport.isAvailable(), false)
      await assert.rejects(
        () => transport.start(),
        /远程投屏|浏览器|remote display|cannot let the computer|unavailable|不可用/i,
      )
    } finally {
      if (prev) (globalThis as { location: Location }).location = prev
    }
  })

  it('treats DEV preview as unavailable when the Vite LAN host is not listening', async () => {
    __setDisplayLanPreviewForTests(true)
    const transport = resolveDisplayLanTransport()
    assert.equal(transport.kind, 'preview')
    assert.equal(await transport.isAvailable(), false)
    await assert.rejects(
      () => transport.start(),
      /远程投屏|浏览器|remote display|cannot let the computer|unavailable|不可用/i,
    )
  })

  it('does not use the preview transport when the native bridge is present', async () => {
    __setDisplayLanPreviewForTests(true)
    const prev = (globalThis as { location?: Location }).location
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      displayLanRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { available: true },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
    try {
      const transport = resolveDisplayLanTransport()
      assert.equal(transport.kind, 'native-bridge')
    } finally {
      if (prev) (globalThis as { location: Location }).location = prev
      delete (globalThis as { window?: unknown }).window
    }
  })

  it('does not treat a failed LAN check as an online success', async () => {
    __setDisplayLanTransportForTests(
      mockTransport({
        async isAvailable() {
          return false
        },
      }),
    )
    assert.equal(await isDisplayLanAvailable(), false)
    assert.equal(resolveDisplayLanTransport().kind, 'native-bridge')
  })

  it('uses SepzokIos.displayLanRpc when the iOS host exposes it', async () => {
    const prev = (globalThis as { location?: Location }).location
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      displayLanRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { available: true },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
    try {
      const transport = resolveDisplayLanTransport()
      assert.equal(transport.kind, 'native-bridge')
      assert.equal(await transport.isAvailable(), true)
    } finally {
      if (prev) (globalThis as { location: Location }).location = prev
      delete (globalThis as { window?: unknown }).window
    }
  })

  it('native start requests nearby_wifi before displayLanRpc', async () => {
    __setDisplayLanPreviewForTests(false)
    const order: string[] = []
    const bus = new EventTarget()
    const prev = (globalThis as { location?: Location }).location
    const android = {
      canPinShortcut: () => false,
      pinShortcut: () => undefined,
      displayLanRpc(this: unknown, _token: string, method: string) {
        if (this !== android) throw new Error('must call on bridge')
        order.push(`lan:${method}`)
        if (method === 'start') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              lanUrl: 'http://192.168.1.8:9/display',
              loopbackUrl: 'http://127.0.0.1:9',
              port: 9,
            },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== android) throw new Error('must call on bridge')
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
      __sepzokHostBridgeToken: 't',
      __sepzokShipping: { profileId: 'android-oss-x-sideload' },
      SepzokAndroid: android,
      addEventListener: bus.addEventListener.bind(bus),
      removeEventListener: bus.removeEventListener.bind(bus),
      dispatchEvent: bus.dispatchEvent.bind(bus),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    }
    try {
      const transport = resolveDisplayLanTransport()
      assert.equal(transport.kind, 'native-bridge')
      await transport.start()
      assert.deepEqual(order, ['perm-request', 'lan:start'])
      const page = globalThis.window as { __sepzokShipping?: unknown }
      delete page.__sepzokShipping
      order.length = 0
      await transport.start()
      assert.deepEqual(order, ['lan:start'])
    } finally {
      if (prev) (globalThis as { location: Location }).location = prev
      delete (globalThis as { window?: unknown }).window
    }
  })
})

describe('cast-display status copy', () => {
  it('keeps the start-failure line in industry wording', () => {
    const text = castDisplayZh['errors.display.lanStartFailed']
    assert.ok(text)
    assert.doesNotMatch(text, ORAL_STATUS_PATTERN)
  })
})
