import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  hasNativeDataStore,
  hasNativeSecureStore,
  nativeEmuDevSessionRpc,
  peekHostBridgeToken,
  waitForHostBridgeToken,
} from './nativeRpc.ts'

describe('nativeRpc host token gate', () => {
  const prevWindow = globalThis.window
  const prevLocation = globalThis.location

  afterEach(() => {
    if (prevWindow === undefined) {
      Reflect.deleteProperty(globalThis, 'window')
    } else {
      globalThis.window = prevWindow
    }
    if (prevLocation === undefined) {
      Reflect.deleteProperty(globalThis, 'location')
    } else {
      globalThis.location = prevLocation
    }
  })

  it('does not treat native stores as ready before the host token is injected', () => {
    const location = { hostname: 'appassets.androidplatform.net' }
    globalThis.location = location as Location
    globalThis.window = {
      location,
      SepzokAndroid: {
        dataStoreRpc: () => '{"ok":true,"status":200,"body":{}}',
        secureStoreRpc: () => '{"ok":true,"status":200,"body":{"missing":true}}',
      },
    } as unknown as Window & typeof globalThis
    assert.equal(peekHostBridgeToken(), '')
    assert.equal(hasNativeDataStore(), false)
    assert.equal(hasNativeSecureStore(), false)
    globalThis.window.__sepzokHostBridgeToken = 'tok'
    assert.equal(peekHostBridgeToken(), 'tok')
    assert.equal(hasNativeDataStore(), true)
    assert.equal(hasNativeSecureStore(), true)
  })

  it('waitForHostBridgeToken resolves immediately off the installed app', async () => {
    await waitForHostBridgeToken(50)
  })

  it('emu session rpc returns a soft envelope and does not throw on 404', () => {
    const location = { hostname: 'appassets.androidplatform.net' }
    globalThis.location = location as Location
    globalThis.window = {
      location,
      __sepzokHostBridgeToken: 'tok',
      SepzokAndroid: {
        emuDevSessionRpc: () =>
          '{"ok":false,"status":404,"body":{"error":"disabled"}}',
      },
    } as unknown as Window & typeof globalThis
    const env = nativeEmuDevSessionRpc('get')
    assert.equal(env?.ok, false)
    assert.equal(env?.status, 404)
    assert.equal(env?.body.error, 'disabled')
  })
})
