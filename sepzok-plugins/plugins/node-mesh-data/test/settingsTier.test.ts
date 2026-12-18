import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const page = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('node-mesh-data settings tiers', () => {
  it('keeps the session read scope on the toggle and the save handler', () => {
    assert.doesNotMatch(page, /field-hint|settings-page-intro|<SettingsHint\b|settings-intro-with-hint/)
    assert.doesNotMatch(page, /createElement\(\s*SettingsGroup,\s*\{[^}]*\bhint\b/)
    assert.match(page, /hint: t\('settings\.node\.direction\.data\.hint'\)/)
    assert.match(page, /testId: 'direction-share-session'/)
    assert.match(page, /saveMineHostSharePrefs\(\{ allowSession: next \}\)/)
    assert.match(zh, /读取本机的会话数据/)
    assert.match(en, /read this device\\'s session data/)
  })
})
