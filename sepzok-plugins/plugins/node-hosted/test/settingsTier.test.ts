import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const page = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('node-hosted settings tiers', () => {
  it('keeps the empty state in the group and does not add a page intro', () => {
    assert.doesNotMatch(page, /field-hint|settings-page-intro|<SettingsHint\b|settings-intro-with-hint/)
    assert.match(page, /className: 'settings-section-preview'/)
    assert.match(page, /data-testid': 'settings-node-hosted-empty'/)
    assert.match(page, /settings\.node\.hosted\.empty/)
    assert.match(page, /showScanCard: false/)
    assert.match(zh, /'settings\.node\.hosted\.empty': '还没有托管节点'/)
    assert.match(en, /'settings\.node\.hosted\.empty': 'No hosted nodes yet'/)
  })
})
