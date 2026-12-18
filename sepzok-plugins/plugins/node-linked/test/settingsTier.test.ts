import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const page = readFileSync(new URL('../web/settingsPage.ts', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('node-linked settings tiers', () => {
  it('keeps the connect consequence on the group footer', () => {
    assert.doesNotMatch(page, /field-hint|settings-page-intro|<SettingsHint\b|settings-intro-with-hint/)
    assert.match(page, /footer: t\('settings\.node\.linked\.hint'\)/)
    assert.match(page, /testId: 'mine-devices-open-linked'/)
    assert.match(page, /onClick: \(\) => \{\s*requestLinkedConnectOther\(\)/)
    assert.match(zh, /连接别人的随造实例后，可以在首页查看并使用对方的应用与目录/)
    assert.match(en, /browse and use their apps and folders from Home/)
  })
})
