import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('prefer official cloud choice UI', () => {
  it('segments 随造服务 / 自带 and wires mine + byok on the own side', () => {
    const choice = readFileSync(
      join(here, '../../components/online-settings/PreferOfficialCloudChoice.tsx'),
      'utf8',
    )
    const segment = readFileSync(
      join(here, '../../components/SettingsSegmentedChoice.tsx'),
      'utf8',
    )
    const sheet = readFileSync(
      join(here, '../../components/HostCapabilitySheet.tsx'),
      'utf8',
    )
    assert.match(segment, /settings-segmented-choice-tabs/)
    assert.match(choice, /SettingsSegmentedChoice/)
    assert.match(choice, /isByokShippingAllowed/)
    assert.doesNotMatch(choice, /selfhostServiceUiAllowed/)
    assert.doesNotMatch(choice, /prefer-cloud-own-mine/)
    assert.doesNotMatch(choice, /allowSelfhost/)
    assert.doesNotMatch(choice, /showHint/)
    assert.doesNotMatch(choice, /prefer-cloud-lead/)
    assert.doesNotMatch(choice, /settings\.online\.preferCloud\.hint/)
    assert.doesNotMatch(choice, /settings\.online\.preferCloud\.officialHint/)
    assert.doesNotMatch(choice, /settings\.online\.preferCloud\.ownHint/)
    assert.match(choice, /SettingsNavRow/)
    assert.match(choice, /testId="prefer-cloud-official-primary"/)
    assert.match(choice, /onOpenPoints/)
    assert.match(choice, /testId="prefer-cloud-official-subscribe"/)
    assert.doesNotMatch(choice, /prefer-cloud-action/)
    assert.match(choice, /testId="prefer-cloud-own-byok"/)
    assert.match(choice, /testId="prefer-cloud-own-ondevice"/)
    assert.doesNotMatch(sheet, /showHint/)
    assert.match(sheet, /settings\.online\.preferCloud\.gateBody/)
    assert.match(choice, /preferCloudGateConfirmLabel/)
    assert.match(sheet, /PreferOfficialCloudChoice/)
    assert.match(sheet, /preferCloudGateConfirmLabel/)
    assert.match(sheet, /gate\.kind === 'byok'/)
    assert.doesNotMatch(
      sheet,
      /offer === 'download'[\s\S]{0,200}chrome\.capabilitySheet\.login/,
    )
    assert.match(
      sheet,
      /offer === 'download'[\s\S]{0,500}footerStart[\s\S]{0,200}openSettings/,
    )
    assert.match(
      sheet,
      /offer === 'download'[\s\S]{0,300}onCancel=\{dismiss\}/,
    )
  })

  it('deletes deprecated first-run connect remind and own-ai welcome', () => {
    const chromeZh = readFileSync(
      join(here, '../i18n/locales/zh-CN/chrome.ts'),
      'utf8',
    )
    assert.doesNotMatch(chromeZh, /firstRun\.connectRemind/)
    assert.doesNotMatch(chromeZh, /firstRun\.ownAi\./)
  })

})
