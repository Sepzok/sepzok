import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installAndroidOssXSlot } from './capability/androidOssXSlot.ts'
import {
  canOpenHostAppSettings,
  canUseHostPermissions,
  ensureHostPermission,
  getHostPermissionStatus,
  HOST_PERMISSION_GROUPS,
  openHostAppSettings,
  requestHostPermission,
} from './hostPermissions.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

function installAndroidWindow(permissionRpc: (...args: unknown[]) => string) {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'appassets.androidplatform.net',
  }
  const bus = new EventTarget()
  ;(globalThis as { window: unknown }).window = {
    __sepzokHostBridgeToken: 'token-test',
    SepzokAndroid: {
      canPinShortcut: () => false,
      pinShortcut: () => undefined,
      pluginCall(
        _token: unknown,
        pluginId: unknown,
        method: unknown,
        body: unknown,
      ) {
        assert.equal(pluginId, 'host-permissions')
        return permissionRpc(_token, method, body)
      },
    },
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
    dispatchEvent: bus.dispatchEvent.bind(bus),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
  installAndroidOssXSlot()
}

describe('hostPermissions', () => {
  it('lists bluetooth as its own group (not nearby_wifi)', () => {
    assert.ok(HOST_PERMISSION_GROUPS.includes('bluetooth'))
    assert.ok(HOST_PERMISSION_GROUPS.includes('nearby_wifi'))
    assert.notEqual(
      HOST_PERMISSION_GROUPS.indexOf('bluetooth'),
      HOST_PERMISSION_GROUPS.indexOf('nearby_wifi'),
    )
  })

  it('reports unsupported without permissionRpc', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'token-test',
      SepzokAndroid: {
        canPinShortcut: () => false,
        pinShortcut: () => undefined,
      },
    }
    assert.equal(canUseHostPermissions(), false)
    assert.equal(getHostPermissionStatus('notifications'), 'unsupported')
  })

  it('reads status via permissionRpc', () => {
    installAndroidWindow((_t, method, body) => {
      assert.equal(method, 'status')
      assert.match(String(body), /notifications/)
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { group: 'notifications', status: 'granted' },
      })
    })
    assert.equal(canUseHostPermissions(), true)
    assert.equal(getHostPermissionStatus('notifications'), 'granted')
  })

  it('requestHostPermission waits for sepzok-host-permission', async () => {
    installAndroidWindow((_t, method) => {
      if (method === 'status') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { group: 'camera', status: 'prompt' },
        })
      }
      assert.equal(method, 'request')
      queueMicrotask(() => {
        window.dispatchEvent(
          new CustomEvent('sepzok-host-permission', {
            detail: { group: 'camera', granted: true },
          }),
        )
      })
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { pending: true, group: 'camera' },
      })
    })
    assert.equal(await requestHostPermission('camera'), 'granted')
  })

  it('resolves unsupported when the channel slot is absent', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const bus = new EventTarget()
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'token-test',
      SepzokAndroid: {
        pluginCall() {
          throw new Error('channel off must not call host-permissions')
        },
      },
      addEventListener: bus.addEventListener.bind(bus),
      removeEventListener: bus.removeEventListener.bind(bus),
      dispatchEvent: bus.dispatchEvent.bind(bus),
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    }
    assert.equal(await requestHostPermission('camera'), 'unsupported')
  })

  it('requestHostPermission maps result=denied', async () => {
    installAndroidWindow((_t, method) => {
      if (method === 'status') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { group: 'microphone', status: 'prompt' },
        })
      }
      queueMicrotask(() => {
        window.dispatchEvent(
          new CustomEvent('sepzok-host-permission', {
            detail: { group: 'microphone', granted: false, result: 'denied' },
          }),
        )
      })
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { pending: true, group: 'microphone' },
      })
    })
    assert.equal(await requestHostPermission('microphone'), 'denied')
  })

  it('openHostAppSettings calls permissionRpc openSettings', () => {
    let opened = false
    installAndroidWindow((_t, method) => {
      if (method === 'status') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { group: 'microphone', status: 'granted' },
        })
      }
      assert.equal(method, 'openSettings')
      opened = true
      return JSON.stringify({ ok: true, status: 200, body: { opened: true } })
    })
    assert.equal(canOpenHostAppSettings(), true)
    assert.equal(openHostAppSettings(), true)
    assert.equal(opened, true)
  })

  it('ensureHostPermission is unsupported without permissionRpc', async () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'token-test',
      SepzokAndroid: {
        canPinShortcut: () => false,
        pinShortcut: () => undefined,
      },
    }
    assert.equal(await ensureHostPermission('nearby_wifi'), 'unsupported')
  })

  it('ensureHostPermission skips request when already granted', async () => {
    const methods: string[] = []
    installAndroidWindow((_t, method) => {
      methods.push(String(method))
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { group: 'nearby_wifi', status: 'granted' },
      })
    })
    assert.equal(await ensureHostPermission('nearby_wifi'), 'granted')
    assert.deepEqual(methods, ['status'])
  })

  it('ensureHostPermission requests when status is prompt', async () => {
    installAndroidWindow((_t, method) => {
      if (method === 'status') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { group: 'notifications', status: 'prompt' },
        })
      }
      assert.equal(method, 'request')
      queueMicrotask(() => {
        window.dispatchEvent(
          new CustomEvent('sepzok-host-permission', {
            detail: { group: 'notifications', granted: true },
          }),
        )
      })
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { pending: true, group: 'notifications' },
      })
    })
    assert.equal(await ensureHostPermission('notifications'), 'granted')
  })

  it('uses SepzokIos.permissionRpc on the installed iOS app', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      permissionRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) {
          throw new Error("native bridge method can't be invoked on a non-injected object")
        }
        assert.equal(method, 'status')
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { group: 'microphone', status: 'granted' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'token-test',
      SepzokIos: bridge,
    }
    assert.equal(canUseHostPermissions(), true)
    assert.equal(getHostPermissionStatus('microphone'), 'granted')
  })
})
