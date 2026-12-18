import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import {
  applyOnDeviceCoreKitScriptSrcs,
  canUseOnDeviceAssetKit,
  queueWebglCoreOnDeviceDownload,
  replaceHostedCoreKitUrlsWithNative,
} from './ondevice.ts'
import { hostedAssetKitModuleUrl } from './hosted.ts'
import { nativeWebglCoreModuleUrl, WEBGL_CORE_ONDEVICE_PACK_ID } from './webglCorePack.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

describe('asset kit on-device bridge', () => {
  it('is unavailable without the native RPC', () => {
    assert.equal(canUseOnDeviceAssetKit(), false)
    queueWebglCoreOnDeviceDownload()
  })

  it('pack id is stable', () => {
    assert.equal(WEBGL_CORE_ONDEVICE_PACK_ID, 'webgl-core-ondevice')
  })

  it('does not invent a native script src when the channel has no hosting base', () => {
    assert.equal(hostedAssetKitModuleUrl('textures-core'), '')
    assert.equal(hostedAssetKitModuleUrl('cc0-pbr'), '')
    const html = `<script src=""></script><script src=""></script>`
    const out = replaceHostedCoreKitUrlsWithNative(html)
    assert.equal(out, html)
    assert.doesNotMatch(out, /appassets\.androidplatform\.net/)
    assert.equal(nativeWebglCoreModuleUrl('textures-core').includes('textures-core.js'), true)
  })

  it('keeps hosted core kit URLs when the on-device pack is not installed', () => {
    const cloud = hostedAssetKitModuleUrl('textures-core')
    const html = `<script src="${cloud}"></script>`
    assert.equal(applyOnDeviceCoreKitScriptSrcs(html), html)
  })

  it('ensure skips cloud sync when native webgl core is available', () => {
    const src = readFileSync(new URL('./ensure.ts', import.meta.url), 'utf8')
    assert.match(src, /preferCloud && !useNativeCore/)
    assert.match(src, /cloudOnly && !options\?\.preferCloud && !useNativeCore/)
    assert.doesNotMatch(
      src,
      /if \(options\?\.preferCloud\) \{\s*await syncAssetKitFromCloud\(\)/,
    )
  })
})
