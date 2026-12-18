import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readSettingsViewSources } from '../../views/settings/settingsViewSources.test.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('first-run welcome layout', () => {
  it('invite gate leads with experience and keeps login secondary', () => {
    const src = readFileSync(
      join(here, '../../views/InviteGateView.tsx'),
      'utf8',
    )
    assert.match(src, /variant="primary"[\s\S]*onClick=\{onSkip\}/)
    assert.match(src, /invite-gate-secondary[\s\S]*onSubmit|invite-gate-secondary[\s\S]*setLoginOpen/)
    assert.match(src, /chrome\.firstRun\.invite\.skip/)
  })

  it('settings hub wires the two-choice switch and cloud backup', () => {
    const settings = readSettingsViewSources()
    const row = readFileSync(
      join(here, '../../components/online-settings/PreferOfficialCloudRow.tsx'),
      'utf8',
    )
    assert.doesNotMatch(settings, /OfficialCloudFeaturesPage/)
    assert.match(
      settings,
      /registryRows\('online-account', \['online-connection'\]\)/,
    )
    assert.doesNotMatch(settings, /online-official-features/)
    assert.match(
      settings,
      /page === 'ai' \? \(\s*<PreferOfficialCloudRow/,
    )
    assert.doesNotMatch(
      settings,
      /effectivePage === 'account-cloud'[\s\S]{0,400}PreferOfficialCloudRow/,
    )
    assert.match(row, /PreferOfficialCloudChoice/)
    assert.match(row, /onNavigate/)
    const choiceUi = readFileSync(
      join(here, '../../components/online-settings/PreferOfficialCloudChoice.tsx'),
      'utf8',
    )
    const segment = readFileSync(
      join(here, '../../components/SettingsSegmentedChoice.tsx'),
      'utf8',
    )
    const css = readSettingsCss()
    const keyboard = readFileSync(
      join(here, '../../components/KeyboardSettingsSection.tsx'),
      'utf8',
    )
    const choiceRow = readFileSync(
      join(here, '../../components/SettingsChoiceRow.tsx'),
      'utf8',
    )
    assert.match(choiceUi, /settings\.online\.preferCloud\.official/)
    assert.match(choiceUi, /settings\.online\.preferCloud\.own/)
    assert.doesNotMatch(choiceUi, /settings\.online\.preferCloud\.hint/)
    assert.doesNotMatch(choiceUi, /settings\.online\.preferCloud\.officialHint/)
    assert.doesNotMatch(choiceUi, /settings\.online\.preferCloud\.ownHint/)
    assert.match(choiceUi, /officialLogin'\)\}\s+preview=\{quotaPreview\}\s+onClick=\{\(\) => actions\.onLogin\(\)\}/)
    assert.match(choiceUi, /officialQuota'\)\}\s+preview=\{quotaPreview\}\s+detail=\{quotaDetail\}/)
    assert.match(choiceUi, /ownConfigByok'\)\}\s+preview=\{byokPreview\}/)
    assert.match(choiceUi, /setPreferOfficialCloudEnabled\(id === 'official'\)/)
    assert.match(choiceUi, /onOpenMine/)
    assert.match(segment, /settings-segmented-choice/)
    assert.match(css, /\.settings-segmented-choice\s*\{/)
    assert.match(css, /\.settings-choice-preview\s*\{[^}]*white-space:\s*normal/)
    assert.match(choiceRow, /settings-nav-text/)
    assert.match(keyboard, /<SettingsChoiceRow[\s\S]*preview=/)
    const en = readFileSync(
      join(here, '../../lib/i18n/locales/en/settings.ts'),
      'utf8',
    )
    const zh = readFileSync(
      join(here, '../../lib/i18n/locales/zh-CN/settings.ts'),
      'utf8',
    )
    assert.doesNotMatch(en, /settings\.online\.preferCloud\.hint/)
    assert.doesNotMatch(zh, /settings\.online\.preferCloud\.hint/)
    assert.match(en, /settings\.online\.preferCloud\.official.: 'Sepzok service'/)
    assert.match(zh, /settings\.online\.preferCloud\.official.: '随造服务'/)
    assert.match(zh, /settings\.online\.preferCloud\.own.: '自备密钥'/)
    assert.match(en, /settings\.hub\.backup.: 'Off-site backup'/)
    assert.match(zh, /settings\.hub\.backup.: '云备份'/)
  })
})
