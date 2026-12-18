import assert from 'node:assert/strict'
import { afterEach, before, beforeEach, describe, it } from 'node:test'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from '../aigcLabel.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
import type { PocketApp } from '../../types.ts'
import { downloadPackedApk, packApkAvailable, packLightAppApk } from './packApk.ts'
import { installAndroidOssXSlot } from '../capability/androidOssXSlot.ts'
import {
  isDesktopPackApkReady,
  resetDesktopPackApkHostForTests,
} from './desktopPackHost.ts'

function sampleApp(overrides: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'note-1',
    name: '日记',
    description: '',
    files: { 'index.html': '<html></html>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    packageVersion: '2.3.0',
    ...overrides,
  }
}

describe('packApkAvailable', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
  })

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  it('is false without a pack bridge', () => {
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
    }
    assert.equal(packApkAvailable(), false)
  })

  it('is false without a host token', () => {
    const bridge = {
      pluginCall() {
        throw new Error('should not call without token')
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: '',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    assert.equal(packApkAvailable(), false)
  })

  it('is true when available reports a template', () => {
    const bridge = {
      pluginCall(this: unknown, token: string, pluginId: string, method: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        assert.equal(token, 't')
        assert.equal(pluginId, 'pack-apk')
        assert.equal(method, 'available')
        return JSON.stringify({ ok: true, hasTemplate: true })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    assert.equal(packApkAvailable(), true)
  })

  it('is false when available reports no template', () => {
    const bridge = {
      pluginCall(this: unknown) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        return JSON.stringify({ ok: true, hasTemplate: false })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    assert.equal(packApkAvailable(), false)
  })

  it('is false when available returns invalid JSON', () => {
    const bridge = {
      pluginCall(this: unknown) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        return 'not-json'
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    assert.equal(packApkAvailable(), false)
  })

  it('is false when the RPC throws', () => {
    const bridge = {
      pluginCall(this: unknown) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        throw new Error('bridge down')
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    assert.equal(packApkAvailable(), false)
  })

  it('ignores a reported template when the channel slot is absent', async () => {
    const bridge = {
      pluginCall() {
        throw new Error('channel off must not call the pack plugin')
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.equal(packApkAvailable(), false)
    await assert.rejects(
      () => packLightAppApk(sampleApp()),
      /当前安装包不能打成安装包/,
    )
  })
})

describe('packLightAppApk', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  beforeEach(() => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
  })

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
    delete (globalThis as { localStorage?: Storage }).localStorage
    resetDesktopPackApkHostForTests()
  })

  it('sends packageVersion and empty icon when the app has no icon', async () => {
    let body: Record<string, unknown> = {}
    const bridge = {
      pluginCall(
        this: unknown,
        _token: string,
        pluginId: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        assert.equal(pluginId, 'pack-apk')
        assert.equal(method, 'pack')
        body = JSON.parse(bodyJson) as Record<string, unknown>
        return JSON.stringify({
          ok: true,
          path: '/tmp/a.apk',
          packageName: 'app.pocket.play.xabc',
          versionCode: 3,
          versionName: '2.3.0',
          fileName: 'a.apk',
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    const result = await packLightAppApk(sampleApp())
    assert.equal(body.packageVersion, '2.3.0')
    assert.equal(body.userKey, '')
    assert.equal(body.iconPngBase64, '')
    assert.equal(body.templateKind, 'local')
    assert.equal(result.versionCode, 3)
    assert.equal(result.versionName, '2.3.0')
  })

  it('refuses to pack an app that needs an account', async () => {
    await assert.rejects(
      () =>
        packLightAppApk(
          sampleApp({
            requestedCapabilities: [
              { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
            ],
          }),
        ),
      /Apps that need an account cannot be packed/,
    )
  })

  it('sends account id as userKey and never the display name', async () => {
    const { setCloudSessionToken, saveCachedCloudAccount } = await import('../cloud/prefs.ts')
    const memory = new Map<string, string>()
    const store: Storage = {
      get length() {
        return memory.size
      },
      clear() {
        memory.clear()
      },
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null
      },
      key(index: number) {
        return [...memory.keys()][index] ?? null
      },
      removeItem(key: string) {
        memory.delete(key)
      },
      setItem(key: string, value: string) {
        memory.set(key, String(value))
      },
    }
    Object.defineProperty(globalThis, 'localStorage', {
      value: store,
      configurable: true,
    })
    let body: Record<string, unknown> = {}
    const bridge = {
      pluginCall(
        this: unknown,
        _token: string,
        pluginId: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        assert.equal(pluginId, 'pack-apk')
        assert.equal(method, 'pack')
        body = JSON.parse(bodyJson) as Record<string, unknown>
        return JSON.stringify({
          ok: true,
          path: '/tmp/a.apk',
          packageName: 'app.localusr.play.xabc',
          versionCode: 1,
          versionName: '2.3.0',
          fileName: 'a.apk',
        })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
      addEventListener() {},
      dispatchEvent() {
        return true
      },
    }
    installAndroidOssXSlot()
    setCloudSessionToken('sess-1')
    saveCachedCloudAccount({
      id: 'acct-42',
      email: 'a@b.c',
      displayName: '阿饼',
      plan: 'free',
      quotaLimit: 1,
      quotaUsed: 0,
      quotaRemaining: 1,
      hasDiagnosticConsent: false,
    })
    await packLightAppApk(sampleApp())
    assert.equal(body.userKey, 'acct-42')
    assert.notEqual(body.userKey, '阿饼')
    assert.equal(JSON.stringify(body).includes('阿饼'), false)
  })

  it('fails when the app has an icon that cannot be rasterized', async () => {
    const bridge = {
      pluginCall() {
        throw new Error('should not pack without an icon png')
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    installAndroidOssXSlot()
    await assert.rejects(
      () =>
        packLightAppApk(
          sampleApp({
            icon: { kind: 'catalog', id: 'note', color: '#fff', background: '#123' },
          }),
        ),
      /icon|图标/,
    )
  })
})

describe('desktop pack availability', () => {
  afterEach(() => {
    resetDesktopPackApkHostForTests()
    delete (globalThis as { window?: unknown }).window
    delete (globalThis as { location?: Location }).location
  })

  it('is false on desktop until the host probe succeeds', () => {
    ;(globalThis as { location: { hostname: string; protocol: string } }).location = {
      hostname: '127.0.0.1',
      protocol: 'http:',
    }
    ;(globalThis as { window: unknown }).window = {}
    assert.equal(isDesktopPackApkReady(), false)
    assert.equal(packApkAvailable(), false)
  })

  it('refuses to download an APK from any path except the local pack host', () => {
    assert.throws(() => downloadPackedApk('https://example.com/app.apk'))
    assert.throws(() => downloadPackedApk('/__sepzok/pack-installer/file/abc'))
  })
})

describe('pack rewrite', () => {
  it('does not rewrite versionName inside DEX (string_ids must stay sorted)', async () => {
    const { readFileSync } = await import('node:fs')
    const { dirname, join } = await import('node:path')
    const { fileURLToPath } = await import('node:url')
    const here = dirname(fileURLToPath(import.meta.url))
    const kotlin = readFileSync(
      join(
        here,
        '../../../plugins/pack-apk/android/src/main/kotlin/app/sepzok/plugin/pack/PlayerZipRewriter.kt',
      ),
      'utf8',
    )
    const node = readFileSync(
      join(here, '../../../scripts/lib/player-zip-rewriter.mjs'),
      'utf8',
    )
    assert.match(kotlin, /if \(nameOnZip\.endsWith\("\.dex"\)\) return raw/)
    assert.match(node, /if \(nameOnZip\.endsWith\('\.dex'\)\) return Buffer\.from\(raw\)/)
  })
})
