import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const page = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('node-mesh-compute settings tiers', () => {
  it('keeps the engine exposure on the toggle and the save handler', () => {
    assert.doesNotMatch(page, /field-hint|settings-page-intro|<SettingsHint\b|settings-intro-with-hint/)
    assert.doesNotMatch(page, /createElement\(\s*SettingsGroup,\s*\{[^}]*\bhint\b/)
    assert.match(page, /hint: t\('settings\.node\.direction\.compute\.hint'\)/)
    assert.match(page, /testId: 'direction-share-compute'/)
    assert.match(page, /saveMineHostSharePrefs\(\{ allowCompute: next \}\)/)
    assert.match(zh, /对话、识图、生图和语音引擎/)
    assert.match(en, /chat, vision, image, and speech engines/)
  })
})
