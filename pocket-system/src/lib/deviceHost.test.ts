import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  acquireHostDeviceWake,
  getDeviceCapabilities,
  handleDeviceBridgeRequest,
  hasNativeDeviceBridge,
  isDeviceBridgeRequest,
  isHostDeviceWakeHeld,
  keepDeviceAwake,
  releaseAllDeviceWake,
  releaseHostDeviceWake,
  resetDeviceWakeForTests,
  vibrateDevice,
} from './deviceHost.ts'

describe('pocket.device host bridge', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    setLocaleForTests('zh-CN')
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
  })

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    resetDeviceWakeForTests()
    delete (globalThis as { window?: unknown }).window
    delete (globalThis as { navigator?: unknown }).navigator
    delete (globalThis as { document?: unknown }).document
  })

  it('isDeviceBridgeRequest validates shape', () => {
    assert.equal(isDeviceBridgeRequest(null), false)
    assert.equal(
      isDeviceBridgeRequest({
        source: 'sepzok-device',
        type: 'request',
        id: 1,
        method: 'keepAwake',
      }),
      true,
    )
    assert.equal(
      isDeviceBridgeRequest({
        source: 'sepzap-remind',
        type: 'request',
        id: 1,
        method: 'keepAwake',
      }),
      false,
    )
  })

  it('web vibrate reports unsupported without navigator.vibrate', async () => {
    ;(globalThis as { navigator: object }).navigator = {}
    const result = vibrateDevice(12)
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'unsupported')
    const caps = getDeviceCapabilities()
    assert.equal(caps.vibrate, false)
    assert.equal(caps.wakeLock, false)
  })

  it('native getCapabilities does not probe Web vibrate/wakeLock', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { navigator: object }).navigator = {}
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'device-bridge') throw new Error(pluginId)
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { vibrate: true, wakeLock: true },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.equal(hasNativeDeviceBridge(), true)
    const caps = getDeviceCapabilities()
    assert.equal(caps.vibrate, true)
    assert.equal(caps.wakeLock, true)
  })

  it('native vibrate calls deviceRpc on the bridge object', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls: Array<{ method: string; body: string }> = []
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string, bodyJson: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'device-bridge') throw new Error(pluginId)
        calls.push({ method, body: bodyJson })
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { ok: true },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    const result = await handleDeviceBridgeRequest({
      source: 'sepzok-device',
      type: 'request',
      id: 1,
      method: 'vibrate',
      params: { pattern: [10, 30, 18] },
    })
    assert.deepEqual(result, { ok: true })
    assert.equal(calls.length, 1)
    assert.equal(calls[0]!.method, 'vibrate')
    const sent = JSON.parse(calls[0]!.body) as { pattern: number[] }
    assert.deepEqual(sent.pattern, [10, 30, 18])
  })

  it('uses SepzokIos.deviceRpc on the installed iOS app', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      deviceRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        if (method === 'available') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { vibrate: true, wakeLock: true },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
    assert.equal(hasNativeDeviceBridge(), true)
    const caps = getDeviceCapabilities()
    assert.equal(caps.vibrate, true)
    assert.equal(caps.wakeLock, true)
  })

  it('native host wake is idempotent and survives releaseAll', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls: string[] = []
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'device-bridge') throw new Error(pluginId)
        calls.push(method)
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { ok: true },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    const first = await acquireHostDeviceWake()
    const second = await acquireHostDeviceWake()
    assert.equal(first.ok, true)
    assert.equal(second.ok, true)
    assert.equal(isHostDeviceWakeHeld(), true)
    assert.deepEqual(calls, ['keepAwake'])
    await keepDeviceAwake()
    releaseAllDeviceWake()
    assert.equal(isHostDeviceWakeHeld(), true)
    assert.deepEqual(calls, ['keepAwake', 'keepAwake', 'releaseAll', 'keepAwake'])
    releaseHostDeviceWake()
    assert.equal(isHostDeviceWakeHeld(), false)
    assert.equal(calls.at(-1), 'releaseAwake')
  })

  it('native host wake failure does not mark held', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'device-bridge') throw new Error(pluginId)
        if (method === 'keepAwake') {
          return JSON.stringify({
            ok: false,
            status: 500,
            body: { error: '无法在主线程设置常亮' },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: { ok: true } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    const result = await acquireHostDeviceWake()
    assert.equal(result.ok, false)
    assert.equal(isHostDeviceWakeHeld(), false)
  })

  it('native releaseAll re-keepAwake failure clears host hold', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    let keepCalls = 0
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'device-bridge') throw new Error(pluginId)
        if (method === 'keepAwake') {
          keepCalls += 1
          if (keepCalls > 1) {
            return JSON.stringify({
              ok: false,
              status: 500,
              body: { error: '无法在主线程设置常亮' },
            })
          }
        }
        return JSON.stringify({ ok: true, status: 200, body: { ok: true } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    const acquired = await acquireHostDeviceWake()
    assert.equal(acquired.ok, true)
    releaseAllDeviceWake()
    assert.equal(isHostDeviceWakeHeld(), false)
  })

  it('native releaseAll without host hold does not re-keepAwake', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const calls: string[] = []
    const bridge = {
      pluginCall(this: unknown, _token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'device-bridge') throw new Error(pluginId)
        calls.push(method)
        return JSON.stringify({ ok: true, status: 200, body: { ok: true } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    await keepDeviceAwake()
    releaseAllDeviceWake()
    assert.deepEqual(calls, ['keepAwake', 'releaseAll'])
    assert.equal(isHostDeviceWakeHeld(), false)
  })

  it('web host wake survives releaseAll and clears on system release', async () => {
    let released = 0
    let onRelease: (() => void) | null = null
    const sentinel = {
      released: false,
      addEventListener(type: string, cb: () => void) {
        if (type === 'release') onRelease = cb
      },
      async release() {
        released += 1
        this.released = true
      },
    }
    let requests = 0
    ;(globalThis as { navigator: { wakeLock: { request: () => Promise<typeof sentinel> } } }).navigator =
      {
        wakeLock: {
          request: async () => {
            requests += 1
            return sentinel
          },
        },
      }
    const first = await acquireHostDeviceWake()
    assert.equal(first.ok, true)
    assert.equal(isHostDeviceWakeHeld(), true)
    assert.equal(requests, 1)
    await keepDeviceAwake()
    releaseAllDeviceWake()
    assert.equal(released, 0)
    assert.equal(isHostDeviceWakeHeld(), true)
    releaseHostDeviceWake()
    assert.equal(isHostDeviceWakeHeld(), false)
    assert.equal(released, 1)

    const again = await acquireHostDeviceWake()
    assert.equal(again.ok, true)
    assert.equal(requests, 2)
    onRelease?.()
    assert.equal(isHostDeviceWakeHeld(), false)
    const afterSystem = await acquireHostDeviceWake()
    assert.equal(afterSystem.ok, true)
    assert.equal(requests, 3)
  })

  it('web host wake unsupported does not mark held', async () => {
    ;(globalThis as { navigator: object }).navigator = {}
    const result = await acquireHostDeviceWake()
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'unsupported')
    assert.equal(isHostDeviceWakeHeld(), false)
    releaseHostDeviceWake()
    assert.equal(isHostDeviceWakeHeld(), false)
  })
})
