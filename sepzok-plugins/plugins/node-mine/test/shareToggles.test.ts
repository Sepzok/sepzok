import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from '../../../src/lib/capability/context.ts'
import { listMeshShareToggles, type HostContribution } from '../../../src/lib/capability/contributions.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'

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

const directionContribution: HostContribution = {
  point: 'mesh.direction',
  id: 'node-mine-test-direction',
  pluginId: 'node-mine-test-direction-plugin',
  order: 10,
  meshDirection: {
    shareClass: 'session',
    slots: ['chat.reply'],
    shareToggle: {
      pref: 'allowSession',
      titleKey: 'settings.mineDevices.shareTitle',
      testId: 'test-share-session',
    },
  },
}

test('share toggles come only from installed mesh.direction contributions', () => {
  resetHostPluginRuntimeForTests()
  try {
    const input = runtimeInput()
    assert.deepEqual(listMeshShareToggles(input), [])

    registerCatalogHostPlugin(
      {
        resolveState: () => 'active' as const,
        id: 'node-mine-test-direction-plugin',
        kind: 'capability',
        space: 'node.mine.test.direction',
        provides: ['node.mine.test.direction'],
        requires: [],
        layer: 'L0',
        titleKey: 'settings.hostPlugin.nodeMine.title',
        summaryKey: 'settings.hostPlugin.nodeMine.summary',
        contributions: [directionContribution],
      },
      {},
    )
    applyHostPlugin('node-mine-test-direction-plugin')

    const toggles = listMeshShareToggles(input)
    assert.equal(toggles.length, 1)
    assert.equal(toggles[0]?.id, 'node-mine-test-direction')
    assert.equal(toggles[0]?.pref, 'allowSession')
    assert.equal(toggles[0]?.testId, 'test-share-session')
    assert.equal(toggles[0]?.titleKey, 'settings.mineDevices.shareTitle')
  } finally {
    resetHostPluginRuntimeForTests()
  }
})
