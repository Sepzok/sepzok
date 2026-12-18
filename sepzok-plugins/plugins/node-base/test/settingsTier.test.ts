import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const page = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('node-base settings tiers', () => {
  it('keeps the empty paired list in the group and the remove control', () => {
    assert.doesNotMatch(page, /field-hint|settings-page-intro|<SettingsHint\b|settings-intro-with-hint/)
    assert.match(page, /className: 'settings-section-preview'/)
    assert.match(page, /settings\.node\.base\.pairedEmpty/)
    assert.match(page, /className: 'settings-text-action is-danger'/)
    assert.match(page, /'data-testid': `node-base-paired-remove-\$\{d\.deviceId\}`/)
    assert.match(page, /onClick: \(\) => setRemoveTarget\(d\)/)
    assert.match(zh, /'settings\.node\.base\.pairedEmpty': '还没有已配对的设备'/)
    assert.match(en, /'settings\.node\.base\.pairedEmpty': 'No paired devices yet'/)
  })
})
