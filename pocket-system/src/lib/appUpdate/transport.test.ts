import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { AppUpdateError } from './types.ts'
import {
  androidAppUpdateRpc,
  checkAppUpdate,
  getLocalShellVersion,
  hasAppUpdateBridge,
} from './transport.ts'

const here = dirname(fileURLToPath(import.meta.url))

function androidPage() {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'appassets.androidplatform.net',
  }
}

describe('app update pluginCall', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    androidPage()
  })

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('is absent without pluginCall', () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: {},
    }
    assert.equal(hasAppUpdateBridge(), false)
  })

  it('rejects a missing host token before the bridge call', () => {
    const bridge = {
      pluginCall() {
        throw new Error('token gate should stop the call')
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: '',
      SepzokAndroid: bridge,
    }
    assert.throws(
      () => androidAppUpdateRpc('getLocalVersion'),
      (err: unknown) => err instanceof AppUpdateError && err.status === 403,
    )
  })

  it('reads the installed version through the open app-version role', async () => {
    // Open trees have no update plugin, but the installed version is always local.
    const bridge = {
      pluginCall(this: unknown) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { versionCode: 12, versionName: '1.2.0', adsOmitted: false },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: bridge,
    }
    const v = await getLocalShellVersion()
    assert.equal(v.versionName, '1.2.0')
    assert.equal(v.versionCode, 12)
  })

  it('surfaces the native reason when the local version read fails', async () => {
    const bridge = {
      pluginCall(this: unknown) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({
          ok: false,
          status: 500,
          body: { error: 'PackageManager 异常', code: 'shell_version_error' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: bridge,
    }
    await assert.rejects(
      () => getLocalShellVersion(),
      (err: unknown) =>
        err instanceof AppUpdateError &&
        err.status === 500 &&
        err.message === 'PackageManager 异常',
    )
  })

  it('keeps the app-update role absent in the open tree without touching the version read', async () => {
    // The update plugin's role row is assembled, not in the open role table.
    // A missing row is role-absent; the stub must not be treated as a version.
    let called = false
    const bridge = {
      pluginCall(this: unknown) {
        called = true
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { versionCode: 12, versionName: '1.2.0', adsOmitted: false },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: bridge,
    }
    assert.equal(hasAppUpdateBridge(), true)
    await assert.rejects(
      () => checkAppUpdate('https://example.test/latest.json'),
      (err: unknown) =>
        err instanceof AppUpdateError &&
        err.status === 404 &&
        err.code === 'bridge_role_absent',
    )
    assert.equal(called, false)
  })

  it('keeps the closed envelope when the update plugin is absent', async () => {
    let called = false
    const bridge = {
      pluginCall(this: unknown) {
        called = true
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({
          ok: false,
          status: 403,
          body: { error: '当前安装包不能应用内更新', code: 'play_store' },
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: bridge,
    }
    await assert.rejects(
      () => checkAppUpdate('https://example.test/latest.json'),
      (err: unknown) =>
        err instanceof AppUpdateError &&
        err.status === 404 &&
        err.code === 'bridge_role_absent',
    )
    assert.equal(called, false)
  })

  it('names the update plugin only on the unified call', () => {
    const transport = readFileSync(join(here, 'transport.ts'), 'utf8')
    const bridge = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt',
      ),
      'utf8',
    )
    assert.match(transport, /APP_UPDATE_ROLE = 'app-update'/)
    assert.match(transport, /APP_VERSION_ROLE = 'app-version'/)
    assert.match(transport, /callPluginByRole\(\s*role/)
    assert.doesNotMatch(transport, /'update'/)
    assert.match(
      readFileSync(join(here, '../nativeHostBridge.ts'), 'utf8'),
      /android\.pluginCall\(/,
    )
    assert.doesNotMatch(transport, /appUpdateRpc/)
    assert.doesNotMatch(bridge, /fun appUpdateRpc/)
    const call = bridge.slice(bridge.indexOf('fun pluginCall'))
    const gate = call.indexOf('denyUnlessHostMethod')
    const dispatch = call.indexOf('PluginRegistry.call')
    assert.ok(gate >= 0 && dispatch > gate)
  })
})
