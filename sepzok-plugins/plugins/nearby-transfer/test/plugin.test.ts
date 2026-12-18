import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getRegisteredHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../../../src/lib/capability/context.ts'
import {
  currentTransferBridge,
  registerTransferBridge,
} from '../../../src/lib/transferBridge.ts'

test('nearby transfer stays unregistered until the host unit is installed', async () => {
  resetHostPluginRuntimeForTests()
  const bridge = currentTransferBridge()
  if (bridge) registerTransferBridge(bridge)()
  assert.equal(currentTransferBridge(), null)
  assert.equal(getRegisteredHostPlugin('nearby-transfer'), undefined)
  const unit = await import('../web/host-units/nearby-transfer.ts')
  assert.equal(currentTransferBridge(), null)
  assert.equal(getRegisteredHostPlugin('nearby-transfer'), undefined)
  try {
    unit.hostRegistration.install?.()
    const installed = currentTransferBridge()
    assert.ok(installed)
    assert.equal(typeof installed.NearbyTransferPanel, 'function')
    const registered = getRegisteredHostPlugin('nearby-transfer')
    assert.ok(registered)
    assert.equal(registered.id, 'nearby-transfer')
    assert.deepEqual(registered.provides, ['nearby.transfer'])
    assert.equal(registered.titleKey, 'settings.hostPlugin.nearbyTransfer.title')
  } finally {
    resetHostPluginRuntimeForTests()
    const live = currentTransferBridge()
    if (live) registerTransferBridge(live)()
  }
})