import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { hostRegistration } from '../web/host-units/node-nearby.ts'
import { messages } from '../web/i18n/index.ts'
import { discoverModeI18nKey } from '../web/discoverMode.ts'
import {
  discoverChannelOn,
  discoverChannelsAfterToggle,
} from '../web/discoverChannelsToggle.ts'

test('node-nearby contributes the devices settings section at order 30', () => {
  const row = (hostRegistration.contributions ?? []).find(
    (c) => c.point === 'settings.section' && c.id === 'plugin:node-nearby',
  )
  assert.ok(row, 'settings.section row plugin:node-nearby is registered')
  assert.equal(row.pluginId, 'node-nearby')
  assert.equal(row.order, 30)
  assert.equal(row.settingsSection?.group, 'devices')
  assert.equal(row.settingsSection?.titleKey, 'settings.hostPlugin.nodeNearby.title')
  assert.equal(row.settingsSection?.descriptionKey, 'settings.hostPlugin.nodeNearby.summary')
  assert.equal(typeof row.settingsSection?.Page, 'function')
})

test('every key used by the nearby settings page resolves in both locales', () => {
  const source = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
  const used = new Set(
    [...source.matchAll(/'(settings\.node\.nearby\.[A-Za-z.]+)'/g)].map((m) => m[1]),
  )
  used.add('settings.hostPlugin.nodeNearby.title')
  used.add('settings.hostPlugin.nodeNearby.summary')
  for (const mode of ['ble', 'lan_multicast', 'scan_only'] as const) {
    const key = discoverModeI18nKey(mode)
    assert.ok(key, `mode ${mode} has a label key`)
    used.add(key)
  }
  assert.ok(used.size >= 8, `expected page keys, got ${used.size}`)
  for (const locale of ['zh-CN', 'en'] as const) {
    const bundle = messages[locale] ?? {}
    for (const key of used) {
      assert.ok(
        typeof bundle[key] === 'string' && bundle[key].trim().length > 0,
        `${locale} missing ${key}`,
      )
    }
  }
  assert.deepEqual(
    Object.keys(messages['zh-CN']).sort(),
    Object.keys(messages.en).sort(),
  )
})

test('nearby settings page source carries the stable testids', () => {
  const source = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
  for (const id of [
    'settings-plugin-node-nearby',
    'node-nearby-discover-ble',
    'node-nearby-discover-lan',
  ]) {
    assert.match(source, new RegExp(id))
  }
})

test('discoverChannelOn treats a missing flag as on', () => {
  assert.equal(discoverChannelOn(undefined, 'ble'), true)
  assert.equal(discoverChannelOn({ ble: false, lan: true }, 'ble'), false)
  assert.equal(discoverChannelOn({ ble: false, lan: true }, 'lan'), true)
})

test('discoverChannelsAfterToggle keeps the other channel and allows both off', () => {
  assert.deepEqual(discoverChannelsAfterToggle({ ble: true, lan: true }, 'ble', false), {
    ble: false,
    lan: true,
  })
  assert.deepEqual(discoverChannelsAfterToggle({ ble: false, lan: true }, 'lan', false), {
    ble: false,
    lan: false,
  })
  assert.deepEqual(discoverChannelsAfterToggle(undefined, 'lan', true), {
    ble: true,
    lan: true,
  })
})
