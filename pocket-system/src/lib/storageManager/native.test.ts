import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { canUseOnDeviceStorageBridge, readNativeDiskInventory } from './native.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

describe('on-device storage bridge', () => {
  it('returns an empty list when the bridge is missing', () => {
    assert.equal(canUseOnDeviceStorageBridge(), false)
    assert.deepEqual(readNativeDiskInventory(), [])
  })

  it('counts registered Android engine packs and ignores unknown engines', () => {
    Object.assign(globalThis, {
      location: { hostname: 'appassets.androidplatform.net' },
      window: {
        __sepzokHostBridgeToken: 't',
        __sepzokShipping: 'android-oss-x-sideload',
        SepzokAndroid: {
          pluginCall() {
            return JSON.stringify({
              ok: true,
              status: 200,
              body: {
                items: [
                  { kind: 'needle-engine', id: 'needle-engine-ondevice', bytes: 14000000 },
                  { kind: 'unknown-engine', id: 'other', bytes: 1 },
                ],
              },
            })
          },
        },
      },
    })
    assert.deepEqual(readNativeDiskInventory(), [
      { kind: 'llm-engine', id: 'needle-engine-ondevice', bytes: 14000000 },
    ])
  })

  it('throws when the bridge is present but inventory fails', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      __sepzokShipping: 'android-oss-x-sideload',
      SepzokAndroid: {
        pluginCall(_token: string, pluginId: string, method: string) {
          if (pluginId !== 'ondevice-base' || method !== 'storage/inventory') {
            throw new Error(`${pluginId} ${method}`)
          }
          return JSON.stringify({
            ok: false,
            status: 500,
            body: { error: 'walk failed' },
          })
        },
      },
    }
    assert.equal(canUseOnDeviceStorageBridge(), true)
    assert.throws(() => readNativeDiskInventory(), /walk failed/)
  })
})
