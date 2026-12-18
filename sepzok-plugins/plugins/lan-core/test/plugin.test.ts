import assert from 'node:assert/strict'
import test from 'node:test'
import { createPluginHost, definePlugin } from '../../../packages/plugin-api/src/index.ts'
import { currentLanBridge, registerLanBridge } from '../../../src/lib/lanBridge.ts'

const plugin = definePlugin({
  manifest: {
    id: 'lan-core',
    apiVersion: '1',
    distribution: 'open',
    provides: ['lan.rooms'],
  },
  api: { methods: [{ name: 'ping', caller: 'host' }], events: [] },
  async call(method) {
    return { id: 'lan-core', method }
  },
})

test('lan-core answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('lan-core', 'ping', {}), { id: 'lan-core', method: 'ping' })
  host.remove('lan-core')
  await assert.rejects(() => host.call('lan-core', 'ping', {}), /not installed/)
})

test('lan bridge stays unregistered until the host unit is installed', async () => {
  assert.equal(currentLanBridge(), null)
  const unit = await import('../web/host-units/lan-core.ts')
  assert.equal(currentLanBridge(), null)
  unit.hostRegistration.install?.()
  const bridge = currentLanBridge()
  assert.ok(bridge)
  assert.equal(typeof bridge.isLanBridgeRequest, 'function')
  assert.equal(typeof bridge.handleLanBridgeRequest, 'function')
  assert.equal(typeof bridge.subscribeLanHostEvents, 'function')
  registerLanBridge(bridge)()
  assert.equal(currentLanBridge(), null)
})
