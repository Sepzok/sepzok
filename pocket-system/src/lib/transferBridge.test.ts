import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  currentTransferBridge,
  nearbyTransferShipped,
  registerTransferBridge,
  subscribeTransferBridge,
  type TransferBridge,
} from './transferBridge.ts'
import { hostUnitBundled } from './capability/hostPluginBundle.ts'

function fakeBridge(): TransferBridge {
  return {
    NearbyTransferPanel: () => null,
    setNearbyReceiveIntent: () => {},
    cancelNearbyTransfer: async () => {},
  }
}

describe('transfer bridge registration', () => {
  it('notifies subscribers when the unit registers and when it leaves', () => {
    let calls = 0
    const stop = subscribeTransferBridge(() => {
      calls += 1
    })
    assert.equal(currentTransferBridge(), null)
    const bridge = fakeBridge()
    const unregister = registerTransferBridge(bridge)
    assert.equal(calls, 1)
    assert.equal(currentTransferBridge(), bridge)
    unregister()
    assert.equal(calls, 2)
    assert.equal(currentTransferBridge(), null)
    stop()
    registerTransferBridge(fakeBridge())()
    assert.equal(calls, 2, 'unsubscribed listener must not fire')
  })

  it('a stale unregister does not drop a newer bridge', () => {
    const first = registerTransferBridge(fakeBridge())
    const second = fakeBridge()
    const unregisterSecond = registerTransferBridge(second)
    first()
    assert.equal(currentTransferBridge(), second)
    unregisterSecond()
  })

  it('shipped follows the unit list, which is known before the bridge registers', () => {
    const slot = globalThis as Record<string, unknown>
    slot.__CHANNEL_CAPABILITIES__ = { 'nearby.transfer': 'on' }
    try {
      assert.equal(nearbyTransferShipped(), true)
    } finally {
      delete slot.__CHANNEL_CAPABILITIES__
    }
    assert.equal(nearbyTransferShipped(), false)
    assert.equal(currentTransferBridge(), null)
  })
})
