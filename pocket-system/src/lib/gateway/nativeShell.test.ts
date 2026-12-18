import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  ANDROID_GATEWAY_BASE,
  IOS_GATEWAY_BASE,
  hasAndroidGatewayBridge,
  hasIosGatewayBridge,
  isNativeGatewayTransport,
  resolveGatewayTransport,
} from './androidBridge.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

describe('native shell gateway transport', () => {
  it('detects ios-bridge when hostname and SepzokIos.gatewayRpc exist', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    ;(globalThis as { window: unknown }).window = {
      SepzokIos: {
        gatewayRpc: () =>
          JSON.stringify({ ok: true, status: 200, body: { ok: true } }),
      },
    }
    assert.equal(hasIosGatewayBridge(), true)
    assert.equal(hasAndroidGatewayBridge(), false)
    assert.equal(resolveGatewayTransport(), 'ios-bridge')
    assert.equal(isNativeGatewayTransport('ios-bridge'), true)
    assert.equal(IOS_GATEWAY_BASE, 'native://ios-gateway')
  })

  it('detects android-bridge when android hostname and SepzokAndroid exist', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    ;(globalThis as { window: unknown }).window = {
      SepzokAndroid: {
        canPinShortcut: () => false,
        pinShortcut: () => undefined,
        gatewayRpc: () =>
          JSON.stringify({ ok: true, status: 200, body: { ok: true } }),
      },
    }
    assert.equal(hasAndroidGatewayBridge(), true)
    assert.equal(resolveGatewayTransport(), 'android-bridge')
    assert.equal(ANDROID_GATEWAY_BASE, 'native://android-gateway')
  })

  it('uses http transport outside native shells', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    assert.equal(resolveGatewayTransport(), 'http')
  })

  it('throws when ios shell lacks gatewayRpc', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    ;(globalThis as { window: unknown }).window = {
      SepzokIos: {},
    }
    assert.throws(() => resolveGatewayTransport(), /SepzokIos|gatewayRpc|网关/)
  })
})

describe('ios native feature bridges', () => {
  it('exposes lanRpc on SepzokIos type surface for SPA', () => {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'tok',
      SepzokIos: {
        lanRpc: () =>
          JSON.stringify({
            ok: true,
            status: 200,
            body: { available: true },
          }),
        alertRpc: () =>
          JSON.stringify({
            ok: true,
            status: 200,
            body: { present: true, scheduleNative: true },
          }),
        canPinShortcut: () => true,
      },
    }
    assert.equal(typeof window.SepzokIos?.lanRpc, 'function')
    assert.equal(typeof window.SepzokIos?.alertRpc, 'function')
    assert.equal(window.SepzokIos?.canPinShortcut?.(), true)
  })
})
