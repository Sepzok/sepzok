import assert from 'node:assert/strict'
import test from 'node:test'
import { listHomeTiers } from '../../../src/lib/capability/contributions.ts'
import {
  applyHostPlugin,
  getRegisteredHostPlugin,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from '../../../src/lib/capability/context.ts'
import { currentLinkedBridge, registerLinkedBridge } from '../../../src/lib/linkedBridge.ts'

function runtimeInput(): HostRuntimeInput {
  return {
    fiberState: () => undefined,
    aiTransport: 'byok',
    hasLocalLlmKey: false,
    cloudEnabled: false,
    hasCloudSession: false,
    p3dGranted: false,
    drawGranted: false,
    connections: [],
    activeHomePluginId: 'home-in-use',
    activeSkinId: 'plain',
    activeStudioChromeId: 'studio-chrome-mascot',
    speechAsrPluginId: 'speech-asr',
    speechTtsPluginId: 'speech-tts',
    installedSpeechPackIds: [],
    installedLlmModelIds: [],
    isHostPluginUserEnabled: () => true,
  }
}

test('node linked stays unregistered until the host unit is installed', async () => {
  resetHostPluginRuntimeForTests()
  const bridge = currentLinkedBridge()
  if (bridge) registerLinkedBridge(bridge)()
  assert.equal(currentLinkedBridge(), null)
  assert.equal(getRegisteredHostPlugin('node-linked'), undefined)
  const unit = await import('../web/host-units/node-linked.ts')
  assert.equal(currentLinkedBridge(), null)
  assert.equal(getRegisteredHostPlugin('node-linked'), undefined)
  try {
    unit.hostRegistration.install?.()
    const installed = currentLinkedBridge()
    assert.ok(installed)
    assert.equal(typeof installed.LinkedHomePanel, 'function')
    assert.equal(typeof installed.LinkedSetupSheet, 'function')
    assert.equal(typeof installed.DshLinkedAdminApp, 'function')
    assert.equal(typeof installed.DshLinkedRailApp, 'function')
    assert.equal(typeof installed.requestLinkedConnectOther, 'function')
    assert.equal(typeof installed.requestLinkedDiscoverSelf, 'function')
    assert.equal(typeof installed.shouldOfferLinkedSetupAtCreate, 'function')
    const registered = getRegisteredHostPlugin('node-linked')
    assert.ok(registered)
    assert.equal(registered.contributions?.length, 2)
    assert.equal(
      registered.contributions?.filter((r) => r.point === 'home.tier').length,
      1,
    )
    assert.equal(
      registered.contributions?.filter((r) => r.point === 'settings.section').length,
      1,
    )
    const input = runtimeInput()
    assert.deepEqual(listHomeTiers(input), [])
    applyHostPlugin('node-linked')
    const tiers = listHomeTiers(input)
    assert.equal(tiers.length, 1)
    assert.equal(tiers[0]?.id, 'linked')
    assert.equal(tiers[0]?.titleKey, 'settings.hostPlugin.nodeLinked.title')
  } finally {
    resetHostPluginRuntimeForTests()
    const live = currentLinkedBridge()
    if (live) registerLinkedBridge(live)()
  }
})
