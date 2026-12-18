import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createPluginHost, definePlugin } from '../../../packages/plugin-api/src/index.ts'
import { deviceMenuRouteComponents } from '../../../src/lib/capability/deviceMenuRoutes.ts'
import {
  findSettingsSection,
  listDeviceMenu,
  listHomeTiers,
} from '../../../src/lib/capability/contributions.ts'
import {
  applyHostPlugin,
  getRegisteredHostPlugin,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from '../../../src/lib/capability/context.ts'
import {
  readHostNodeSurface,
  resetHostNodeSurfacesForTests,
} from '../../../src/lib/hostNodeSurfaces.ts'
import { currentPairBridge, registerPairBridge } from '../../../src/lib/pairBridge.ts'

const plugin = definePlugin({
  manifest: {
    id: 'node-base',
    apiVersion: '1',
    distribution: 'open',
    provides: ['node.base'],
  },
  api: { methods: [{ name: 'ping', caller: 'host' }], events: [] },
  async call(method) {
    return { id: 'node-base', method }
  },
})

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

test('node-base answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('node-base', 'ping', {}), {
    id: 'node-base',
    method: 'ping',
  })
  host.remove('node-base')
  await assert.rejects(() => host.call('node-base', 'ping', {}), /not installed/)
})

test('node base stays unregistered until the host unit is installed', async () => {
  resetHostPluginRuntimeForTests()
  const bridge = currentPairBridge()
  if (bridge) registerPairBridge(bridge)()
  assert.equal(currentPairBridge(), null)
  assert.equal(getRegisteredHostPlugin('node-base'), undefined)
  const unit = await import('../web/host-units/node-base.ts')
  assert.equal(currentPairBridge(), null)
  assert.equal(getRegisteredHostPlugin('node-base'), undefined)
  try {
    unit.hostRegistration.install?.()
    assert.equal(typeof readHostNodeSurface('HomeDeviceMenu'), 'function')
    assert.equal(typeof readHostNodeSurface('removeHomeDevice'), 'function')
    const installed = currentPairBridge()
    assert.ok(installed)
    assert.equal(typeof installed.setPairActor, 'function')
    assert.equal(typeof installed.getPairActor, 'function')
    assert.equal(typeof installed.notifyPairInboxPublishedIfPair, 'function')
    const registered = getRegisteredHostPlugin('node-base')
    assert.ok(registered)
    assert.equal(registered.contributions?.length, 2)
    const input = runtimeInput()
    assert.deepEqual(listHomeTiers(input), [])
    applyHostPlugin('node-base')
    const tiers = listHomeTiers(input)
    assert.equal(tiers.length, 1)
    assert.equal(tiers[0]?.id, 'devices')
    assert.equal(tiers[0]?.titleKey, 'chrome.home.deviceMenu')
    const menu = listDeviceMenu(input)
    assert.equal(menu.length, 1)
    assert.equal(menu[0]?.route, 'devices')
    assert.equal(deviceMenuRouteComponents(input)[0]?.View.name, 'DeviceMenuView')
    assert.equal(findSettingsSection('device-connections', input) ?? undefined, undefined)
  } finally {
    resetHostNodeSurfacesForTests()
    resetHostPluginRuntimeForTests()
    const live = currentPairBridge()
    if (live) registerPairBridge(live)()
  }
})
