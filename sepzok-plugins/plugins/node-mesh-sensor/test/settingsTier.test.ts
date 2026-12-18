import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const page = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('node-mesh-sensor settings tiers', () => {
  it('keeps the confirm-before-use scope on the toggle and the save handler', () => {
    assert.doesNotMatch(page, /field-hint|settings-page-intro|<SettingsHint\b|settings-intro-with-hint/)
    assert.doesNotMatch(page, /createElement\(\s*SettingsGroup,\s*\{[^}]*\bhint\b/)
    assert.match(page, /hint: t\('settings\.node\.direction\.sensor\.hint'\)/)
    assert.match(page, /testId: 'direction-share-sensors'/)
    assert.match(page, /saveMineHostSharePrefs\(\{ allowSensors: next \}\)/)
    assert.match(zh, /在你确认后使用本机的麦克风和相机/)
    assert.match(en, /after you confirm/)
  })
})
