import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const page = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('node-nearby settings tiers', () => {
  it('keeps the missing-capability error and the current mode on the group', () => {
    assert.doesNotMatch(page, /field-hint|<SettingsHint\b|settings-intro-with-hint/)
    assert.match(page, /className: 'settings-page-intro'/)
    assert.match(page, /className: 'settings-error'/)
    assert.match(page, /settings-page-intro[\s\S]{0,160}settings\.node\.nearby\.unavailable/)
    assert.doesNotMatch(page, /settings-page-intro[\s\S]{0,240}node-nearby-discover-mode/)
    assert.match(page, /'data-testid': 'node-nearby-discover-mode'/)
    assert.match(page, /t\(modeKey\)/)
    assert.match(page, /testId: 'node-nearby-discover-ble'/)
    assert.match(page, /testId: 'node-nearby-discover-lan'/)
    assert.match(page, /onChange: \(next: boolean\) => void toggle\('ble', next\)/)
    assert.match(page, /onChange: \(next: boolean\) => void toggle\('lan', next\)/)
    assert.match(zh, /'settings\.node\.nearby\.unavailable': '当前设备不支持附近发现'/)
    assert.match(en, /'settings\.node\.nearby\.unavailable': 'Nearby discovery is not available on this device'/)
  })
})
