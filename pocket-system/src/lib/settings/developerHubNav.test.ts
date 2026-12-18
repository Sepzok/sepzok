import { resolveActive } from '../capability/hostPluginState.ts'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../capability/context.ts'
import { collectHostRuntimeInput } from '../capability/input.ts'
import type { HostContribution } from '../capability/contributions.ts'
import { resetSlotBackendsForTests } from '../capability/slots.ts'
import { resetHostPluginPrefsForTests } from '../capability/hostPluginPrefs.ts'
import { pluginGatedSettingsRouteVisible } from './pluginNavVisibility.ts'

const LOCAL_DEV_HUB_CONTRIBUTIONS = [
  {
    point: 'settings.nav',
    id: 'keyboard',
    pluginId: 'speech-ime',
    order: 20,
    settingsNav: {
      parent: 'developer-hub',
      titleKey: 'settings.nav.keyboard',
      previewKey: 'settings.nav.keyboard.preview',
      targetPage: 'keyboard',
      groupTag: 'local',
    },
  },
  {
    point: 'settings.nav',
    id: 'gateway',
    pluginId: 'device-bridge',
    order: 10,
    settingsNav: {
      parent: 'developer-hub',
      titleKey: 'settings.nav.gateway',
      previewKey: 'settings.nav.gateway.preview',
      targetPage: 'gateway',
      groupTag: 'local',
    },
  },
] satisfies HostContribution[]
import {
  developerHubNavContributionMissingGroup,
  developerHubNavIdsByGroup,
  developerHubRegistryRoutesMissingGroup,
  listDeveloperHubNavEntries,
} from './developerHubNav.ts'

function registerLocalDevHubPlugins(): void {
  registerHostPlugin({
    resolveState: resolveActive,
    id: 'speech-ime',
    kind: 'speech-io',
    space: 'speech.ime',
    provides: ['speech.ime'],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.speechIme.title',
    summaryKey: 'settings.hostPlugin.speechIme.summary',
    contributions: [LOCAL_DEV_HUB_CONTRIBUTIONS[0]],
  })
  registerHostPlugin({
    resolveState: resolveActive,
    id: 'device-bridge',
    kind: 'capability',
    space: 'device.bridge',
    provides: [],
    requires: [],
    layer: 'L0',
    titleKey: 'settings.hostPlugin.deviceBridge.title',
    summaryKey: 'settings.hostPlugin.deviceBridge.summary',
    contributions: [LOCAL_DEV_HUB_CONTRIBUTIONS[1]],
  })
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetHostPluginPrefsForTests()
})

function routeVisible(id: Parameters<typeof pluginGatedSettingsRouteVisible>[0]) {
  const input = collectHostRuntimeInput()
  return pluginGatedSettingsRouteVisible(id, input)
}

describe('developer hub nav grouping', () => {
  it('registry developer-hub children with titles declare developerHubGroup', () => {
    assert.deepEqual(developerHubRegistryRoutesMissingGroup().map((row) => row.id), [])
  })

  it('buckets kernel registry pages by developerHubGroup', () => {
    const input = collectHostRuntimeInput()
    const groups = developerHubNavIdsByGroup(input, () => true)
    assert.deepEqual(groups.debug, [
      'host-plugins',
      'developer-sessions',
      'developer',
      'online-webhook',
    ])
    assert.deepEqual(groups.studio, ['studio-harness', 'harness', 'appAccess'])
    assert.deepEqual(groups.local, [])
  })

  it('places plugin nav rows in the local group when plugins apply', () => {
    registerLocalDevHubPlugins()
    applyHostPlugin('speech-ime')
    applyHostPlugin('device-bridge')
    const input = collectHostRuntimeInput()
    const visible = (id: Parameters<typeof pluginGatedSettingsRouteVisible>[0]) =>
      pluginGatedSettingsRouteVisible(id, input)
    const groups = developerHubNavIdsByGroup(input, visible)
    assert.deepEqual(groups.local, ['gateway', 'keyboard'])
    assert.equal(developerHubNavContributionMissingGroup(input).length, 0)
  })

  it('lists stable debug-before-studio-before-local ordering', () => {
    registerLocalDevHubPlugins()
    applyHostPlugin('device-bridge')
    const input = collectHostRuntimeInput()
    const entries = listDeveloperHubNavEntries(input, routeVisible)
    const tags = entries.map((entry) => entry.groupTag)
    assert.deepEqual(
      [...new Set(tags)],
      ['debug', 'studio', 'local'].filter((tag) => tags.includes(tag as (typeof tags)[number])),
    )
    assert.equal(entries[0]?.groupTag, 'debug')
    assert.equal(entries.at(-1)?.groupTag, 'local')
  })
})