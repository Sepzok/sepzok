import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getRegisteredHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../../../src/lib/capability/context.ts'
import { currentHostedBridge, registerHostedBridge } from '../../../src/lib/hostedBridge.ts'

test('node hosted stays unregistered until the host unit is installed', async () => {
  resetHostPluginRuntimeForTests()
  const bridge = currentHostedBridge()
  if (bridge) registerHostedBridge(bridge)()
  assert.equal(currentHostedBridge(), null)
  assert.equal(getRegisteredHostPlugin('node-hosted'), undefined)
  const unit = await import('../web/host-units/node-hosted.ts')
  assert.equal(currentHostedBridge(), null)
  assert.equal(getRegisteredHostPlugin('node-hosted'), undefined)
  try {
    unit.hostRegistration.install?.()
    const installed = currentHostedBridge()
    assert.ok(installed)
    assert.equal(typeof installed.OfficialNodesScanSection, 'function')
    assert.equal(typeof installed.DshSaasLabApp, 'function')
    const registered = getRegisteredHostPlugin('node-hosted')
    assert.ok(registered)
    assert.equal(registered.id, 'node-hosted')
    assert.deepEqual(registered.provides, ['node.hosted'])
    assert.equal(registered.titleKey, 'settings.hostPlugin.nodeHosted.title')
  } finally {
    resetHostPluginRuntimeForTests()
    const live = currentHostedBridge()
    if (live) registerHostedBridge(live)()
  }
})
