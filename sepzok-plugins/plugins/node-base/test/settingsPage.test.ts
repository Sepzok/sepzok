import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { hostRegistration } from '../web/host-units/node-base.ts'
import { messages } from '../web/i18n/index.ts'

function settingsRow() {
  const row = (hostRegistration.contributions ?? []).find(
    (c) => c.point === 'settings.section' && c.id === 'plugin:node-base',
  )
  assert.ok(row, 'settings.section row plugin:node-base is registered')
  return row
}

test('node-base contributes the devices settings section at order 10', () => {
  const row = settingsRow()
  assert.equal(row.pluginId, 'node-base')
  assert.equal(row.order, 10)
  assert.equal(row.settingsSection?.group, 'devices')
  assert.equal(row.settingsSection?.titleKey, 'settings.node.base.title')
  assert.equal(row.settingsSection?.descriptionKey, 'settings.node.base.preview')
  assert.equal(typeof row.settingsSection?.Page, 'function')
})

test('every settings.node.base key used by the page resolves in both locales', () => {
  const source = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
  const used = new Set<string>(
    [...source.matchAll(/'(settings\.node\.base\.[A-Za-z.]+)'/g)].map((m) => m[1]!),
  )
  const section = settingsRow().settingsSection
  used.add(section!.titleKey)
  used.add(section!.descriptionKey)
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
    Object.keys(messages['zh-CN']).filter((k) => k.startsWith('settings.node.base.')).sort(),
    Object.keys(messages.en).filter((k) => k.startsWith('settings.node.base.')).sort(),
  )
})

test('settings page source carries the stable testids', () => {
  const source = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
  for (const id of [
    'settings-plugin-node-base',
    'node-base-local-name',
    'node-base-local-rename',
    'node-base-paired-list',
    'node-base-paired-remove-',
  ]) {
    assert.match(source, new RegExp(id))
  }
})
