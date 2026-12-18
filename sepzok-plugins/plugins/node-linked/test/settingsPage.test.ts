import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { HostContribution } from '../../../src/lib/capability/contributions.ts'
import {
  getRegisteredHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../../../src/lib/capability/context.ts'
import { currentLinkedBridge, registerLinkedBridge } from '../../../src/lib/linkedBridge.ts'
import { messages } from '../web/i18n/index.ts'

const SETTINGS_PAGE_URL = new URL('../web/settingsPage.ts', import.meta.url)
const USED_KEYS = [
  'settings.hostPlugin.nodeLinked.title',
  'settings.hostPlugin.nodeLinked.summary',
  'settings.node.linked.hint',
  'settings.node.linked.connectTitle',
  'settings.mineDevices.openLinkedConnect',
]

test('node linked contributes the devices settings page row', async () => {
  resetHostPluginRuntimeForTests()
  const bridge = currentLinkedBridge()
  if (bridge) registerLinkedBridge(bridge)
  const unit = await import('../web/host-units/node-linked.ts')
  const rows = (unit.hostRegistration.contributions ?? []) as HostContribution[]
  const row = rows.find((r) => r.point === 'settings.section' && r.id === 'plugin:node-linked')
  assert.ok(row, 'settings.section row present')
  assert.equal(row.pluginId, 'node-linked')
  assert.equal(row.order, 40)
  assert.ok(row.settingsSection)
  assert.equal(row.settingsSection.group, 'devices')
  assert.equal(row.settingsSection.titleKey, 'settings.hostPlugin.nodeLinked.title')
  assert.equal(row.settingsSection.descriptionKey, 'settings.hostPlugin.nodeLinked.summary')
  assert.equal(typeof row.settingsSection.Page, 'function')

  try {
    unit.hostRegistration.install?.()
    const registered = getRegisteredHostPlugin('node-linked')
    assert.ok(registered)
    const installed = (registered.contributions ?? []).find(
      (r) => r.point === 'settings.section' && r.id === 'plugin:node-linked',
    )
    assert.ok(installed, 'settings row reaches the registered plugin')
  } finally {
    resetHostPluginRuntimeForTests()
    const live = currentLinkedBridge()
    if (live) registerLinkedBridge(live)
  }
})

test('node linked page keys resolve in both locales', () => {
  for (const key of USED_KEYS) {
    for (const locale of ['zh-CN', 'en'] as const) {
      const value = messages[locale]?.[key]
      assert.ok(typeof value === 'string' && value.trim().length > 0, `${locale} ${key}`)
    }
  }
  assert.deepEqual(
    Object.keys(messages['zh-CN']).filter((k) => k.startsWith('settings.node.linked.')).sort(),
    Object.keys(messages.en).filter((k) => k.startsWith('settings.node.linked.')).sort(),
  )
})

test('node linked page source carries testid and keys', () => {
  const source = readFileSync(SETTINGS_PAGE_URL, 'utf8')
  assert.ok(source.includes('settings-plugin-node-linked'))
  assert.ok(source.includes('mine-devices-open-linked'))
  assert.ok(source.includes('requestLinkedConnectOther'))
  for (const key of ['settings.node.linked.hint', 'settings.node.linked.connectTitle', 'settings.mineDevices.openLinkedConnect']) {
    assert.ok(source.includes(key), key)
  }
})
