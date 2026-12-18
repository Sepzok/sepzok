import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ensureDiscoverBleTransport } from '../web/ensureDiscoverBle.ts'
import type { ReplicaStatus } from '../web/nativeBridge.ts'

function status(partial: Partial<ReplicaStatus> = {}): ReplicaStatus {
  return {
    running: true,
    exposed: false,
    origin: 'http://127.0.0.1:1',
    displayName: 't',
    anonymousId: 'a',
    shortCode: '1234',
    multicastReceiveOk: null,
    peers: [],
    incomingOffers: [],
    incomingMineClaims: [],
    resolvedMineClaims: [],
    ...partial,
  }
}

describe('ensureDiscoverBleTransport', () => {
  it('sets when permission bridge is unsupported', async () => {
    let set = 0
    const result = await ensureDiscoverBleTransport({
      ensurePermission: async () => 'unsupported',
      setBle: () => {
        set += 1
        return status({ bleAvailable: true, bleAdapterEnabled: true })
      },
    })
    assert.equal(set, 1)
    assert.equal(result.ok, true)
    if (result.ok) assert.equal(result.guide, null)
  })

  it('sets when granted and adapter is on', async () => {
    const result = await ensureDiscoverBleTransport({
      ensurePermission: async () => 'granted',
      setBle: () => status({ bleAvailable: true, bleAdapterEnabled: true }),
    })
    assert.equal(result.ok, true)
    if (result.ok) assert.equal(result.guide, null)
  })

  it('does not set when prompt; returns permission guide', async () => {
    let set = 0
    const result = await ensureDiscoverBleTransport({
      ensurePermission: async () => 'prompt',
      setBle: () => {
        set += 1
        return status()
      },
    })
    assert.equal(set, 0)
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.equal(result.guide.kind, 'permission')
      assert.equal(result.guide.denied, false)
    }
  })

  it('does not set when denied; marks denied for settings', async () => {
    let set = 0
    const result = await ensureDiscoverBleTransport({
      ensurePermission: async () => 'denied',
      setBle: () => {
        set += 1
        return status()
      },
    })
    assert.equal(set, 0)
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.equal(result.guide.kind, 'permission')
      assert.equal(result.guide.denied, true)
    }
  })

  it('sets then guides when adapter is off', async () => {
    const result = await ensureDiscoverBleTransport({
      ensurePermission: async () => 'granted',
      setBle: () =>
        status({ bleAvailable: false, bleAdapterEnabled: false }),
    })
    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.guide?.kind, 'adapter')
    }
  })

  it('does not treat missing adapter flag as off', async () => {
    const result = await ensureDiscoverBleTransport({
      ensurePermission: async () => 'unsupported',
      setBle: () => status({ bleAvailable: false }),
    })
    assert.equal(result.ok, true)
    if (result.ok) assert.equal(result.guide, null)
  })
})
