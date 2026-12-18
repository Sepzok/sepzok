import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { resolveActive } from './hostPluginState.ts'
import {
  applyHostPlugin,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
  unregisterHostPlugin,
  type HostRuntimeInput,
} from './context.ts'
import {
  findSettingsSection,
  listDeviceMenu,
  listHomeTiers,
  listSettingsSections,
  resolveEnvironment,
  type HostContribution,
} from './contributions.ts'
import { EnvironmentError } from '../environment/types.ts'
import { deviceMenuRouteComponents } from './deviceMenuRoutes.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import {
  parseGatewayContributions,
  parseHostPluginManifest,
} from './hostPluginManifest.ts'
import { mergePluginMessages } from '../i18n/pluginMessages.ts'

const PLUGIN_ID = 'node-seam-fake'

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

function MineTier() {
  return null
}

function CastView() {
  return null
}

function NodeSettingsPage() {
  return null
}

function registerSeam(contributions: HostContribution[]): void {
  registerHostPlugin({
    id: PLUGIN_ID,
    kind: 'capability',
    resolveState: resolveActive,
    space: 'test.node-seam',
    provides: ['test.node-seam'],
    requires: [],
    layer: 'L0',
    titleKey: 'node.seam',
    summaryKey: 'node.seam',
    contributions,
  })
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('node seams', () => {
  it('lists a home tier only while the plugin is applied', () => {
    const input = runtimeInput()
    assert.deepEqual(listHomeTiers(input), [])
    registerSeam([
      {
        point: 'home.tier',
        id: 'mine',
        pluginId: PLUGIN_ID,
        order: 10,
        homeTier: { titleKey: 'home.mine', Tier: MineTier },
      },
    ])
    assert.deepEqual(listHomeTiers(input), [])
    applyHostPlugin(PLUGIN_ID)
    const tiers = listHomeTiers(input)
    assert.equal(tiers.length, 1)
    assert.equal(tiers[0]?.id, 'mine')
    assert.equal(tiers[0]?.titleKey, 'home.mine')
    assert.equal(tiers[0]?.order, 10)
    assert.equal(tiers[0]?.Tier, MineTier)
    unregisterHostPlugin(PLUGIN_ID)
    assert.deepEqual(listHomeTiers(input), [])
  })

  it('lists a device menu and its route view only while the plugin is applied', () => {
    const input = runtimeInput()
    assert.deepEqual(listDeviceMenu(input), [])
    assert.deepEqual(deviceMenuRouteComponents(input), [])
    registerSeam([
      {
        point: 'device.menu',
        id: 'cast',
        pluginId: PLUGIN_ID,
        order: 20,
        deviceMenu: { titleKey: 'device.menu.cast', route: 'cast', View: CastView },
      },
    ])
    assert.deepEqual(listDeviceMenu(input), [])
    assert.deepEqual(deviceMenuRouteComponents(input), [])
    applyHostPlugin(PLUGIN_ID)
    const menu = listDeviceMenu(input)
    assert.equal(menu.length, 1)
    assert.equal(menu[0]?.id, 'cast')
    assert.equal(menu[0]?.titleKey, 'device.menu.cast')
    assert.equal(menu[0]?.route, 'cast')
    assert.equal(menu[0]?.order, 20)
    const routes = deviceMenuRouteComponents(input)
    assert.equal(routes.length, 1)
    assert.equal(routes[0]?.route, 'cast')
    assert.equal(routes[0]?.View, CastView)
    unregisterHostPlugin(PLUGIN_ID)
    assert.deepEqual(listDeviceMenu(input), [])
    assert.deepEqual(deviceMenuRouteComponents(input), [])
  })

  it('lists a settings section only while the plugin is applied', () => {
    const input = runtimeInput()
    assert.deepEqual(listSettingsSections(input), [])
    assert.equal(findSettingsSection('plugin:node-page', input), null)
    registerSeam([
      {
        point: 'settings.section',
        id: 'plugin:node-page',
        pluginId: PLUGIN_ID,
        order: 30,
        settingsSection: {
          group: 'devices',
          titleKey: 'settings.node.page',
          descriptionKey: 'settings.node.page.desc',
          keywords: ['device'],
          Page: NodeSettingsPage,
        },
      },
    ])
    assert.deepEqual(listSettingsSections(input), [])
    assert.equal(findSettingsSection('plugin:node-page', input), null)
    applyHostPlugin(PLUGIN_ID)
    const sections = listSettingsSections(input)
    assert.equal(sections.length, 1)
    assert.equal(sections[0]?.id, 'plugin:node-page')
    assert.equal(sections[0]?.group, 'devices')
    assert.equal(sections[0]?.titleKey, 'settings.node.page')
    assert.equal(sections[0]?.Page, NodeSettingsPage)
    assert.equal(findSettingsSection('plugin:node-page', input)?.Page, NodeSettingsPage)
    assert.equal(findSettingsSection('missing', input), null)
    unregisterHostPlugin(PLUGIN_ID)
    assert.deepEqual(listSettingsSections(input), [])
    assert.equal(findSettingsSection('plugin:node-page', input), null)
  })

  it('resolves an environment from the first applied provider', () => {
    assert.throws(() => resolveEnvironment('peer:abc'), EnvironmentError)
    registerSeam([
      {
        point: 'environment.provider',
        id: 'miss',
        pluginId: PLUGIN_ID,
        order: 1,
        environmentProvider: { parse: () => null },
      },
      {
        point: 'environment.provider',
        id: 'peer',
        pluginId: PLUGIN_ID,
        order: 2,
        environmentProvider: {
          parse(envId) {
            return envId === 'peer:abc' ? { kind: 'peer', id: 'abc' } : null
          },
        },
      },
      {
        point: 'environment.provider',
        id: 'later',
        pluginId: PLUGIN_ID,
        order: 3,
        environmentProvider: {
          parse(envId) {
            return envId === 'peer:abc' ? { kind: 'peer', id: 'later' } : null
          },
        },
      },
    ])
    assert.throws(() => resolveEnvironment('peer:abc'), EnvironmentError)
    applyHostPlugin(PLUGIN_ID)
    assert.deepEqual(resolveEnvironment('peer:abc'), { kind: 'peer', id: 'abc' })
    assert.deepEqual(resolveEnvironment('cloud:x'), { kind: 'local', id: 'local' })
    unregisterHostPlugin(PLUGIN_ID)
    assert.throws(() => resolveEnvironment('peer:abc'), EnvironmentError)
  })

  it('overlays plugin messages and leaves the other keys', () => {
    const base = {
      'zh-CN': { keep: '保留', title: '旧标题' },
      en: { keep: 'kept', title: 'Old title' },
    }
    assert.equal(mergePluginMessages(base, null), base)
    assert.equal(mergePluginMessages(base, [undefined]), base)
    const merged = mergePluginMessages(base, [
      undefined,
      { 'zh-CN': { title: '新标题' }, en: { title: 'New title' } },
    ])
    assert.equal(merged['zh-CN'].title, '新标题')
    assert.equal(merged['zh-CN'].keep, '保留')
    assert.equal(merged.en.title, 'New title')
    assert.equal(merged.en.keep, 'kept')
    assert.equal(base['zh-CN'].title, '旧标题')
  })

  it('ignores TypeScript contribution fields on a manifest object', () => {
    const parsed = parseGatewayContributions(
      [
        {
          point: 'home.tier',
          id: 'tier',
          Tier: MineTier,
          titleKey: 'home.mine',
        },
        {
          point: 'device.menu',
          id: 'menu',
          View: CastView,
          route: 'cast',
        },
        {
          point: 'settings.section',
          id: 'section',
          Page: NodeSettingsPage,
          targetPage: 'not-a-settings-page',
          group: 'privacy',
        },
        {
          point: 'environment.provider',
          id: 'env',
          parse: () => null,
        },
        {
          point: 'settings.nav',
          id: 'demo-nav',
          settingsNav: {
            parent: 'gateway',
            targetPage: 'gateway-packages',
            titleKey: 'settings.nav.gatewayPackages',
          },
        },
      ],
      ['settings.nav'],
    )
    assert.ok(parsed)
    assert.deepEqual(
      parsed.map((row) => row.id),
      ['demo-nav'],
    )
    assert.equal(parsed[0]?.homeTier, undefined)
    assert.equal(parsed[0]?.settingsSection, undefined)

    const manifest = parseHostPluginManifest({
      id: 'node-seam-manifest',
      kind: 'web-search',
      layer: 'L1',
      provides: [HOST_SPACES.webSearch],
      requires: [],
      titleKey: 'settings.hostPlugin.webSearch.title',
      summaryKey: 'settings.hostPlugin.webSearch.summary',
      permissions: ['web.search'],
      resolveState: 'resolveWebSearch',
      contributions: [
        {
          point: 'settings.section',
          id: 'section',
          Page: NodeSettingsPage,
          targetPage: 'not-a-settings-page',
        },
      ],
    })
    assert.ok(manifest)
    assert.deepEqual(manifest.contributions, [])
  })
})
