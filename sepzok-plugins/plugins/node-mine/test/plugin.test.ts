import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createPluginHost, definePlugin } from '../../../packages/plugin-api/src/index.ts'
import { findSettingsSection } from '../../../src/lib/capability/contributions.ts'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from '../../../src/lib/capability/context.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import {
  currentMineBridge,
  isScopeCacheAppId,
  registerMineBridge,
  syncAllOnlineMinePeers,
} from '../../../src/lib/mineBridge.ts'
import { classifyHostScan, resolveHostScanAction } from '../../../src/lib/hostScan.ts'

const plugin = definePlugin({
  manifest: {
    id: 'node-mine',
    apiVersion: '1',
    distribution: 'open',
    provides: ['node.mine'],
  },
  api: { methods: [{ name: 'ping', caller: 'host' }], events: [] },
  async call(method) {
    return { id: 'node-mine', method }
  },
})

test('device settings page is the manage-only device list', () => {
  const page = readFileSync(
    new URL('../web/deviceSettingsPage.ts', import.meta.url),
    'utf8',
  )
  assert.match(page, /MineDevicesPanel/)
  assert.match(page, /settings-plugin-node-mine/)
  assert.doesNotMatch(page, /settings-device-connections/)
  assert.doesNotMatch(page, /contributedNavRows/)
  assert.doesNotMatch(page, /joinMode/)
  assert.match(page, /reportProcessError/)
  assert.match(page, /HostToast/)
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

test('node-mine registers plugin:node-mine under the devices hub after catalog registration', async () => {
  resetHostPluginRuntimeForTests()
  const unit = await import('../web/host-units/node-mine.ts')
  try {
    registerCatalogHostPlugin(unit.hostPlugin, unit.hostRegistration)
    applyHostPlugin('node-mine')
    const input = runtimeInput()
    assert.equal(findSettingsSection('device-connections', input), null)
    const section = findSettingsSection('plugin:node-mine', input)
    assert.ok(section)
    assert.equal(section.group, 'devices')
    assert.equal(section.titleKey, 'settings.mineDevices.circleTitle')
    assert.equal(section.Page.name, 'DeviceSettingsPage')
  } finally {
    resetHostPluginRuntimeForTests()
  }
})

test('node-mine answers ping and disappears when removed', async () => {
  const host = createPluginHost([plugin])
  assert.deepEqual(await host.call('node-mine', 'ping', {}), { id: 'node-mine', method: 'ping' })
  host.remove('node-mine')
  await assert.rejects(() => host.call('node-mine', 'ping', {}), /not installed/)
})

test('mine bridge stays unregistered until the host unit is installed', async () => {
  const devicePair =
    'sepzok-device:v1:{"sepzokDevice":"v1","deviceId":"d1","name":"Desk","origin":"http://1.2.3.4:9"}'
  const prior = currentMineBridge()
  if (prior) registerMineBridge(prior)()
  assert.equal(currentMineBridge(), null)
  assert.equal(isScopeCacheAppId('linked:a'), false)
  assert.equal(classifyHostScan(devicePair).kind, 'app')
  assert.deepEqual(resolveHostScanAction(devicePair, []), { kind: 'unknown' })
  await assert.rejects(syncAllOnlineMinePeers(), /node\.mine unavailable/)
  const unit = await import('../web/host-units/node-mine.ts')
  assert.equal(currentMineBridge(), null)
  unit.hostRegistration.install?.()
  try {
    assert.equal(currentMineBridge() != null, true)
    assert.equal(isScopeCacheAppId('linked:a'), true)
    const paired = classifyHostScan(devicePair)
    assert.equal(paired.kind, 'mineDevice')
    if (paired.kind === 'mineDevice') assert.equal(paired.draft.deviceId, 'd1')
    const action = resolveHostScanAction(devicePair, [])
    assert.equal(action.kind, 'mineDevice')
    if (action.kind === 'mineDevice') {
      assert.equal(action.draft.deviceId, 'd1')
      assert.equal(action.draft.origin, 'http://1.2.3.4:9')
    }
    await syncAllOnlineMinePeers()
  } finally {
    const bridge = currentMineBridge()
    if (bridge) registerMineBridge(bridge)()
  }
  assert.equal(currentMineBridge(), null)
  assert.equal(isScopeCacheAppId('linked:a'), false)
  await assert.rejects(syncAllOnlineMinePeers(), /node\.mine unavailable/)
})
