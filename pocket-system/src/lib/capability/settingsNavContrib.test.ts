import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  listRegisteredHostPlugins,
  resetHostPluginRuntimeForTests,
} from './context.ts'
import { listContributions, modulesHubSettingsPageIds } from './contributions.ts'
import { collectHostRuntimeInput } from './input.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from './plugins/registerOfficial.ts'
import { resetSlotBackendsForTests } from './slots.ts'
import { resetHostPluginPrefsForTests } from './hostPluginPrefs.ts'
import {
  pluginGatedSettingsRouteVisible,
  settingsNavTargetContributed,
} from '../settings/pluginNavVisibility.ts'

afterEach(() => {
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetOfficialHostPluginFlagForTests()
  resetHostPluginPrefsForTests()
})

describe('settings.nav contributions', () => {
  it('modules root nav stays inactive until a contributing plugin is applied', () => {
    registerOfficialHostPlugins()
    const input = collectHostRuntimeInput()
    const inactive = listContributions('settings.nav', {
      input,
      parent: 'root',
    }).map((row) => row.settingsNav?.targetPage)
    assert.equal(inactive.includes('modules'), false)
  })

  it('modules hub root row requires an applied settings.nav contributor', () => {
    resetHostPluginRuntimeForTests()
    registerOfficialHostPlugins()
    const input = collectHostRuntimeInput()
    assert.equal(settingsNavTargetContributed('modules', input), false)
    assert.equal(pluginGatedSettingsRouteVisible('modules', input), false)

    applyHostPlugin('speech-capture')
    const live = collectHostRuntimeInput()
    assert.equal(settingsNavTargetContributed('modules', live), true)
    const rooted = listContributions('settings.nav', {
      input: live,
      parent: 'root',
    }).map((row) => row.settingsNav?.targetPage)
    assert.ok(rooted.includes('modules'))
  })

  it('developer-hub keyboard and gateway rows require applied contributors', () => {
    resetHostPluginRuntimeForTests()
    registerOfficialHostPlugins()
    const input = collectHostRuntimeInput()
    assert.equal(settingsNavTargetContributed('keyboard', input), false)
    assert.equal(settingsNavTargetContributed('gateway', input), false)
    assert.equal(pluginGatedSettingsRouteVisible('keyboard', input), false)
    assert.equal(pluginGatedSettingsRouteVisible('gateway', input), false)

    applyHostPlugin('speech-ime')
    applyHostPlugin('device-bridge')
    const live = collectHostRuntimeInput()
    const devHub = listContributions('settings.nav', {
      input: live,
      parent: 'developer-hub',
    }).map((row) => row.settingsNav?.targetPage)
    assert.ok(devHub.includes('keyboard'))
    assert.ok(devHub.includes('gateway'))
    assert.equal(pluginGatedSettingsRouteVisible('keyboard', live), true)
    assert.equal(pluginGatedSettingsRouteVisible('gateway', live), true)
    const gateway = devHub.find((page) => page === 'gateway')
    assert.equal(gateway, 'gateway')
    const keyboardRow = listContributions('settings.nav', {
      input: live,
      parent: 'developer-hub',
    }).find((row) => row.settingsNav?.targetPage === 'keyboard')
    const gatewayRow = listContributions('settings.nav', {
      input: live,
      parent: 'developer-hub',
    }).find((row) => row.settingsNav?.targetPage === 'gateway')
    assert.equal(keyboardRow?.settingsNav?.groupTag, 'local')
    assert.equal(gatewayRow?.settingsNav?.groupTag, 'local')
  })
})

describe('modules hub page ids', () => {
  it('derives modules subtree from registry without a static page-id set', () => {
    registerOfficialHostPlugins()
    const input = collectHostRuntimeInput()
    const hubPages = modulesHubSettingsPageIds(input)
    assert.ok(hubPages.has('modules'))
    assert.ok(hubPages.has('speech-mic'))
    assert.ok(hubPages.has('ai-ondevice'))
    assert.ok(hubPages.has('ondevice-memory'))
    assert.ok(hubPages.has('speech-engine'))
    assert.equal(hubPages.has('keyboard'), false)
    const visibility = readFileSync(
      new URL('../settings/pluginNavVisibility.ts', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(visibility, /MODULES_HUB_PAGE_IDS/)
  })
})
