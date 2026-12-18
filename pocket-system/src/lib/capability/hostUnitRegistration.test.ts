import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { hostModulesOn } from '../distribution/mode.ts'
import {
  getRegisteredHostPlugin,
  injectHostSpace,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from './context.ts'
import { HOST_SPACES } from './hostSpaces.ts'
import type { HostContribution } from './contributions.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from './plugins/registerOfficial.ts'
import { registerCatalogHostPlugin } from './hostUnitRegistration.ts'
import { registerHostPlugin } from './context.ts'
import type { HostPlugin } from './hostPluginTypes.ts'
import { computeDesiredHostPlugins, reconcileHostPlugins } from './reconcile.ts'
import { resetSlotBackendsForTests } from './slots.ts'
import { isHostPluginUserEnabled, resetHostPluginPrefsForTests } from './hostPluginPrefs.ts'

function input(partial: Partial<HostRuntimeInput> = {}): HostRuntimeInput {
  return {
    fiberState: () => undefined,
    aiTransport: 'byok',
    hasLocalLlmKey: true,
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
    isHostPluginUserEnabled,
    ...partial,
  }
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetOfficialHostPluginFlagForTests()
  resetHostPluginPrefsForTests()
})

describe('host unit registration', () => {
  it('provides the in-use home as a react surface when that home is selected', () => {
    registerOfficialHostPlugins()
    const runtime = input()
    assert.equal(computeDesiredHostPlugins(runtime).has('home-in-use'), true)
    reconcileHostPlugins(runtime)
    const home = injectHostSpace<{ id: string; kind: string }>(HOST_SPACES.uiHome)
    assert.equal(home?.id, 'home-in-use')
    assert.equal(home?.kind, 'react')
  })

  it('keeps web search absent until an engine is selected', () => {
    registerOfficialHostPlugins()
    assert.equal(computeDesiredHostPlugins(input()).has('web-search'), false)
    assert.equal(
      computeDesiredHostPlugins(input({ webSearchEngine: 'local-engine' })).has('web-search'),
      true,
    )
  })

  it('registers an http connection only when the user added one', () => {
    registerOfficialHostPlugins()
    assert.equal(computeDesiredHostPlugins(input()).has('conn-http'), false)
    const withHttp = input({
      connections: [{ type: 'http', provider: 'custom', enabled: true }],
    })
    assert.equal(computeDesiredHostPlugins(withHttp).has('conn-http'), true)
    const official = input({
      connections: [{ type: 'http', provider: 'openai_compat', enabled: true }],
    })
    assert.equal(computeDesiredHostPlugins(official).has('conn-http'), false)
  })

  it('merges plugin, registration, and install contributions without dropping or duplicating', () => {
    const installOnly: HostContribution = {
      point: 'settings.section',
      id: 'from-install',
      pluginId: 'fake-catalog',
      order: 1,
      settingsSection: {
        group: 'devices',
        titleKey: 'settings.hub.deviceConnections',
        Page: () => null,
      },
    }
    const onPlugin: HostContribution = {
      point: 'home.tier',
      id: 'devices',
      pluginId: 'fake-catalog',
      order: 1,
      homeTier: { titleKey: 'chrome.home.deviceMenu', Tier: () => null },
    }
    const onRegistration: HostContribution = {
      point: 'device.menu',
      id: 'devices',
      pluginId: 'fake-catalog',
      order: 1,
      deviceMenu: {
        titleKey: 'chrome.home.deviceMenu',
        route: 'devices',
      },
    }
    const duplicatePlugin: HostContribution = {
      point: 'home.tier',
      id: 'devices',
      pluginId: 'fake-catalog',
      order: 99,
      homeTier: { titleKey: 'chrome.home.deviceMenu', Tier: () => null },
    }
    const plugin = {
      resolveState: () => 'active' as const,
      id: 'fake-catalog',
      kind: 'capability',
      space: 'fake.catalog',
      provides: ['fake.catalog'],
      requires: [],
      layer: 'L0',
      titleKey: 'settings.hostPlugin.nodeBase.title',
      summaryKey: 'settings.hostPlugin.nodeBase.summary',
      contributions: [onPlugin, duplicatePlugin],
    } satisfies HostPlugin & { contributions: HostContribution[] }

    registerCatalogHostPlugin(plugin, {
      contributions: [onRegistration],
      install() {
        registerHostPlugin({
          ...plugin,
          contributions: [installOnly],
          ready: () => true,
          apply: () => {},
        })
      },
    })

    const registered = getRegisteredHostPlugin('fake-catalog')
    assert.ok(registered?.contributions)
    const keys = registered.contributions.map((row) => `${row.point}:${row.id}`)
    assert.deepEqual(keys.sort(), [
      'device.menu:devices',
      'home.tier:devices',
      'settings.section:from-install',
    ])
    const home = registered.contributions.find(
      (row) => row.point === 'home.tier' && row.id === 'devices',
    )
    assert.equal(home?.order, 1)
  })

  it('omits host-module plugins when the shipping profile turns host modules off', () => {
    registerOfficialHostPlugins()
    const draw = getRegisteredHostPlugin('module-draw')
    const voxel = getRegisteredHostPlugin('module-voxel')
    if (hostModulesOn()) {
      assert.ok(draw)
      assert.ok(voxel)
    } else {
      assert.equal(draw, undefined)
      assert.equal(voxel, undefined)
    }
  })
})
