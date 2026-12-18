import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const view = readFileSync(new URL('../web/DisplayCastView.tsx', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../web/i18n/zh-CN.ts', import.meta.url), 'utf8')
const en = readFileSync(new URL('../web/i18n/en.ts', import.meta.url), 'utf8')

describe('display cast settings tiers', () => {
  it('keeps procedure copy on titled groups and leaves status in the footer', () => {
    assert.doesNotMatch(view, /settings-page-intro|settings-intro-with-hint|<SettingsHint\b|field-hint/)
    assert.match(view, /title=\{t\('display\.cast\.group\.connect'\)\}/)
    assert.match(view, /hint=\{t\('display\.cast\.cloudLead'\)\}/)
    assert.match(view, /title=\{t\('display\.cast\.group\.lan'\)\}/)
    assert.match(view, /hint=\{t\('display\.cast\.lanLead'\)\}/)
    assert.match(view, /footer=\{t\('display\.cast\.hubLead'\)\}/)
    assert.doesNotMatch(view, /display\.cast\.deskHint/)
    assert.match(zh, /'display\.cast\.group\.connect': '连接'/)
    assert.match(en, /'display\.cast\.group\.connect': 'Connection'/)
    assert.match(zh, /'display\.cast\.group\.lan': '同一网络'/)
    assert.match(en, /'display\.cast\.group\.lan': 'Same network'/)
    assert.match(zh, /'display\.cast\.chooseFile': '选择文件'/)
    assert.match(en, /'display\.cast\.chooseFile': 'Choose file'/)
  })
})
