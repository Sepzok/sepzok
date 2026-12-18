import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { hasNativeHostRpc, invokeNativeHostRpc } from './nativeHostBridge.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

describe('nativeHostBridge', () => {
  it('requires a host token', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    ;(globalThis as { window: unknown }).window = {
      SepzokIos: {
        remindRpc() {
          return '{}'
        },
      },
    }
    assert.equal(hasNativeHostRpc('remindRpc'), false)
  })

  it('invokes SepzokIos on the bridge object', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      speechRpc(this: unknown, token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({ ok: true, status: 200, body: { method, token } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
    assert.equal(hasNativeHostRpc('speechRpc'), true)
    const raw = invokeNativeHostRpc('speechRpc', 'available', '{}')
    assert.match(String(raw), /available/)
  })

  it('invokes onDeviceStorageRpc on the Android bridge object', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const bridge = {
      pluginCall(this: unknown, token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'ondevice-base') throw new Error(pluginId)
        return JSON.stringify({ ok: true, status: 200, body: { method, token } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      __sepzokShipping: 'android-oss-x-sideload',
      SepzokAndroid: bridge,
    }
    assert.equal(hasNativeHostRpc('onDeviceStorageRpc'), true)
    const raw = invokeNativeHostRpc('onDeviceStorageRpc', 'inventory', '{}')
    assert.match(String(raw), /inventory/)
  })

  it('invokes assetKitRpc on the Android bridge object', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const bridge = {
      pluginCall(this: unknown, token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        if (pluginId !== 'asset-library') throw new Error(pluginId)
        return JSON.stringify({ ok: true, status: 200, body: { method, token } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      __sepzokShipping: 'android-oss-x-sideload',
      SepzokAndroid: bridge,
    }
    assert.equal(hasNativeHostRpc('assetKitRpc'), true)
    const raw = invokeNativeHostRpc('assetKitRpc', 'available', '{}')
    assert.match(String(raw), /available/)
  })

  it('invokes videoRpc / detectRpc / decisionRpc on the iOS bridge object', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      videoRpc(this: unknown, token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({ ok: true, status: 200, body: { rpc: 'video', method, token } })
      },
      detectRpc(this: unknown, token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({ ok: true, status: 200, body: { rpc: 'detect', method, token } })
      },
      decisionRpc(this: unknown, token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({ ok: true, status: 200, body: { rpc: 'decision', method, token } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
    assert.equal(hasNativeHostRpc('videoRpc'), true)
    assert.equal(hasNativeHostRpc('detectRpc'), true)
    assert.equal(hasNativeHostRpc('decisionRpc'), true)
    assert.match(String(invokeNativeHostRpc('videoRpc', 'available', '{}')), /video/)
    assert.match(String(invokeNativeHostRpc('detectRpc', 'available', '{}')), /detect/)
    assert.match(String(invokeNativeHostRpc('decisionRpc', 'available', '{}')), /decision/)
  })

  it('invokes saveUserFileRpc on the Android bridge object', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const bridge = {
      saveUserFileRpc(this: unknown, token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({ ok: true, status: 200, body: { method, token } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.equal(hasNativeHostRpc('saveUserFileRpc'), true)
    const raw = invokeNativeHostRpc('saveUserFileRpc', 'begin', '{}')
    assert.match(String(raw), /begin/)
  })
})
