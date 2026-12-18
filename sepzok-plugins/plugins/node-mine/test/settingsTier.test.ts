import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const panel = readFileSync(
  new URL('../web/components/MineDevicesPanel.tsx', import.meta.url),
  'utf8',
)
const page = readFileSync(new URL('../web/deviceSettingsPage.ts', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('node-mine settings tiers', () => {
  it('keeps the empty list in the group and the approval consequence in the footer', () => {
    assert.doesNotMatch(panel, /field-hint|settings-page-intro|<SettingsHint\b|settings-intro-with-hint/)
    assert.doesNotMatch(page, /field-hint|settings-page-intro|<SettingsHint\b|settings-intro-with-hint/)
    assert.match(panel, /className="settings-section-preview"/)
    assert.match(panel, /settings\.mineDevices\.empty/)
    assert.match(panel, /footer=\{[\s\S]*?settings\.mineDevices\.pendingHint/)
    assert.match(panel, /data-testid="mine-devices-pending-hint"/)
    assert.match(panel, /className="settings-text-action is-danger"/)
    assert.match(panel, /data-testid=\{`mine-device-remove-\$\{d\.deviceId\}`\}/)
    assert.match(panel, /onClick=\{\(\) => setRemoveTarget\(d\)\}/)
    assert.match(zh, /对方允许后才会出现在名单里/)
    assert.match(en, /only after the other device allows/)
    assert.match(zh, /'settings\.mineDevices\.empty': '还没有添加其他设备。'/)
    assert.match(en, /'settings\.mineDevices\.empty': 'No other devices of yours yet\.'/)
  })
})
