import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import {
  getRegisteredHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../../../src/lib/capability/context.ts'
import { currentHostedBridge, registerHostedBridge } from '../../../src/lib/hostedBridge.ts'
import { messages } from '../web/i18n/index.ts'

const SETTINGS_PAGE_URL = new URL('../web/settingsPage.ts', import.meta.url)
const USED_KEYS = [
  'settings.hostPlugin.nodeHosted.title',
  'settings.hostPlugin.nodeHosted.summary',
  'settings.node.hosted.empty',
  'chrome.home.officialNodesTitle',
  'chrome.home.officialNodesEmpty',
  'chrome.home.officialNodeRemove',
  'chrome.home.officialNodeManage',
  'chrome.home.peerOnline',
]

test('node hosted contributes the devices settings page row', async () => {
  resetHostPluginRuntimeForTests()
  const bridge = currentHostedBridge()
  if (bridge) registerHostedBridge(bridge)
  const unit = await import('../web/host-units/node-hosted.ts')
  const rows = (unit.hostRegistration.contributions ?? []) as HostContribution[]
  const row = rows.find((r) => r.point === 'settings.section' && r.id === 'plugin:node-hosted')
  assert.ok(row, 'settings.section row present')
  assert.equal(row.pluginId, 'node-hosted')
  assert.equal(row.order, 45)
  assert.ok(row.settingsSection)
  assert.equal(row.settingsSection.group, 'devices')
  assert.equal(row.settingsSection.titleKey, 'settings.hostPlugin.nodeHosted.title')
  assert.equal(row.settingsSection.descriptionKey, 'settings.hostPlugin.nodeHosted.summary')
  assert.equal(typeof row.settingsSection.Page, 'function')

  try {
    unit.hostRegistration.install?.()
    const registered = getRegisteredHostPlugin('node-hosted')
    assert.ok(registered)
    const installed = (registered.contributions ?? []).find(
      (r) => r.point === 'settings.section' && r.id === 'plugin:node-hosted',
    )
    assert.ok(installed, 'settings row reaches the registered plugin')
  } finally {
    resetHostPluginRuntimeForTests()
    const live = currentHostedBridge()
    if (live) registerHostedBridge(live)
  }
})

test('node hosted page keys resolve in both locales', () => {
  for (const key of USED_KEYS) {
    for (const locale of ['zh-CN', 'en'] as const) {
      const value = messages[locale]?.[key]
      assert.ok(typeof value === 'string' && value.trim().length > 0, `${locale} ${key}`)
    }
  }
})

test('node hosted page source carries testid and keys', () => {
  const source = readFileSync(SETTINGS_PAGE_URL, 'utf8')
  assert.ok(source.includes('settings-plugin-node-hosted'))
  assert.ok(source.includes('showScanCard: false'))
  assert.ok(source.includes('settings.node.hosted.empty'))
  assert.ok(source.includes("ownerBind === true"))
  assert.ok(source.includes('subscribeMineDevices'))
})
