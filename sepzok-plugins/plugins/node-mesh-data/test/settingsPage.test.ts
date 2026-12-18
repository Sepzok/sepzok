import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { hostRegistration } from '../web/host-units/node-mesh-data.ts'
import { messages } from '../web/i18n/index.ts'

const PLUGIN_ID = 'node-mesh-data'
const contributions = hostRegistration.contributions ?? []

describe('node-mesh-data settings section and share toggle', () => {
  it('registers the settings.section row and the mesh.direction shareToggle', () => {
    const section = contributions.find(
      (row) => row.point === 'settings.section' && row.id === `plugin:${PLUGIN_ID}`,
    )
    assert.ok(section, 'settings.section row missing')
    assert.equal(section.pluginId, PLUGIN_ID)
    assert.equal(section.order, 52)
    assert.equal(section.settingsSection?.group, 'devices')
    assert.equal(
      section.settingsSection?.titleKey,
      'settings.hostPlugin.nodeMeshData.title',
    )
    assert.equal(
      section.settingsSection?.descriptionKey,
      'settings.hostPlugin.nodeMeshData.summary',
    )

    const direction = contributions.find((row) => row.point === 'mesh.direction')
    assert.ok(direction, 'mesh.direction row missing')
    assert.deepEqual(direction.meshDirection?.shareToggle, {
      pref: 'allowSession',
      titleKey: 'settings.mineDevices.shareSession',
      testId: 'mine-host-share-session',
    })
  })

  it('resolves every page key in both locales', () => {
    const keys = [
      'settings.hostPlugin.nodeMeshData.title',
      'settings.hostPlugin.nodeMeshData.summary',
      'settings.node.direction.data.hint',
      'settings.mineDevices.shareSession',
    ]
    for (const key of keys) {
      const zh = messages['zh-CN'][key]
      const en = messages.en[key]
      assert.equal(typeof zh, 'string', `zh-CN missing ${key}`)
      assert.ok(zh.length > 0, `zh-CN empty ${key}`)
      assert.equal(typeof en, 'string', `en missing ${key}`)
      assert.ok(en.length > 0, `en empty ${key}`)
    }
  })

  it('page module carries the test ids', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../web/settingsPage.ts', import.meta.url)),
      'utf8',
    )
    assert.ok(src.includes('settings-plugin-node-mesh-data'))
    assert.ok(src.includes('direction-share-session'))
  })
})
