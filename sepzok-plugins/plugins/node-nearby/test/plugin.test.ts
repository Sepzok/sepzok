import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost, definePlugin } from '../../../packages/plugin-api/src/index.ts'
import {
  readHostNodeSurface,
  resetHostNodeSurfacesForTests,
} from '../../../src/lib/hostNodeSurfaces.ts'
import {
  currentReplicaBridge,
  registerReplicaBridge,
  storageRecordId,
} from '../../../src/lib/replicaBridge.ts'

const plugin = definePlugin({
  manifest: {
    id: 'node-nearby',
    apiVersion: '1',
    distribution: 'open',
    provides: ['node.nearby'],
  },
  api: { methods: [{ name: 'ping', caller: 'host' }], events: [] },
  async call(method) {
    return { id: 'node-nearby', method }
  },
})

test('node-nearby answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('node-nearby', 'ping', {}), { id: 'node-nearby', method: 'ping' })
  host.remove('node-nearby')
  await assert.rejects(() => host.call('node-nearby', 'ping', {}), /not installed/)
})

test('nearby bridge stays unregistered until the host unit is installed', async () => {
  assert.equal(currentReplicaBridge(), null)
  assert.throws(
    () => storageRecordId({ package_key: 'a', key: 'b' }),
    /node\.nearby unavailable/,
  )
  const unit = await import('../web/host-units/node-nearby.ts')
  assert.equal(currentReplicaBridge(), null)
  unit.hostRegistration.install?.()
  try {
    assert.equal(typeof readHostNodeSurface('MineJoinConfirmModal'), 'function')
    assert.equal(typeof readHostNodeSurface('PairOfferHostBridge'), 'function')
    const bridge = currentReplicaBridge()
    assert.ok(bridge)
    assert.equal(typeof bridge.isOpenAppReplicaAvailable, 'function')
    assert.equal(typeof bridge.fetchReplicaStatus, 'function')
    assert.equal(typeof bridge.syncAppStorageWithPeer, 'function')
    assert.equal(typeof bridge.storageRecordId, 'function')
    assert.equal(storageRecordId({ package_key: 'a', key: 'b' }), 'a\u0000b')
  } finally {
    resetHostNodeSurfacesForTests()
    const bridge = currentReplicaBridge()
    if (bridge) registerReplicaBridge(bridge)()
  }
  assert.equal(currentReplicaBridge(), null)
  assert.throws(
    () => storageRecordId({ package_key: 'a', key: 'b' }),
    /node\.nearby unavailable/,
  )
})
