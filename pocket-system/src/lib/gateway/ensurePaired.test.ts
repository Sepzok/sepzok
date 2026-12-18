import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  ensureGatewayPaired,
  ensureNativeGatewayPaired,
  isGatewayPaired,
} from './client.ts'

class MemoryStorage {
  private readonly m = new Map<string, string>()
  getItem(key: string): string | null {
    return this.m.has(key) ? this.m.get(key)! : null
  }
  setItem(key: string, value: string): void {
    this.m.set(key, String(value))
  }
  removeItem(key: string): void {
    this.m.delete(key)
  }
}

function installStorage(): MemoryStorage {
  const store = new MemoryStorage()
  ;(globalThis as unknown as { localStorage?: MemoryStorage }).localStorage = store
  ;(globalThis as { location?: { hostname: string } }).location = {
    hostname: 'localhost',
  }
  return store
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  delete (globalThis as { localStorage?: unknown }).localStorage
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

describe('ensureNativeGatewayPaired', () => {
  it('returns true when hostSessionSecret already exists', async () => {
    const store = installStorage()
    store.setItem(
      'sepzok.gateway.v1',
      JSON.stringify({
        baseUrl: 'http://127.0.0.1:18402',
        hostSessionSecret: 'secret',
      }),
    )
    assert.equal(isGatewayPaired(), true)
    assert.equal(await ensureNativeGatewayPaired(), true)
  })

  it('returns false on http transport when unpaired', async () => {
    installStorage()
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    assert.equal(isGatewayPaired(), false)
    assert.equal(await ensureNativeGatewayPaired(), false)
    assert.equal(isGatewayPaired(), false)
  })
})

describe('ensureGatewayPaired', () => {
  it('returns immediately when already paired', async () => {
    const store = installStorage()
    store.setItem(
      'sepzok.gateway.v1',
      JSON.stringify({
        baseUrl: 'http://127.0.0.1:18402',
        hostSessionSecret: 'secret',
      }),
    )
    await ensureGatewayPaired()
    assert.equal(isGatewayPaired(), true)
  })

  it('throws the probe error on loopback when the gateway is down', async () => {
    installStorage()
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    const prevFetch = globalThis.fetch
    globalThis.fetch = (async () => {
      throw new Error('Cannot reach the local gateway at http://127.0.0.1:18402')
    }) as typeof fetch
    try {
      await assert.rejects(
        () => ensureGatewayPaired(),
        /127\.0\.0\.1:18402|gateway|网关|互联/,
      )
      assert.equal(isGatewayPaired(), false)
    } finally {
      globalThis.fetch = prevFetch
    }
  })
})
