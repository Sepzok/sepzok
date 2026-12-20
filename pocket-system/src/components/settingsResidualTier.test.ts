import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

function walkTsx(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...walkTsx(path))
    else if (name.endsWith('.tsx') && !name.includes('.test.')) out.push(path)
  }
  return out
}

function localeValue(source: string, key: string): string {
  const escaped = key.replace(/\./g, '\\.')
  const match = source.match(new RegExp(`'${escaped}':\\s*'([^']*)'`))
  assert.ok(match, key)
  return match[1]
}

const account = [
  read('src/components/online-settings/OnlineAccountPage.tsx'),
  read('src/components/online-settings/AccountSignedInPanel.tsx'),
  read('src/components/online-settings/AccountAuthFooter.tsx'),
].join('\n')
const phoneForms = read('src/components/online-settings/AccountPhoneForms.tsx')
const formGroup = read('src/components/FormFieldGroup.tsx')
const invite = read('src/views/InviteGateView.tsx')
const slots = read('src/components/ModelSlotsSection.tsx')
const backup = read('src/components/BackupCatalogPanel.tsx')
const network = read('src/components/NetworkAuditSettingsPanel.tsx')
const missing = read('src/components/SettingsMissingNotice.tsx')
const identity = read('src/components/online-settings/OnlineIdentityCard.tsx')
const settingsView = read('src/views/SettingsView.tsx')
const zhSettings = read('src/lib/i18n/locales/zh-CN/settings.ts')
const enSettings = read('src/lib/i18n/locales/en/settings.ts')
const zhGateway = read('src/lib/i18n/locales/zh-CN/settings.gateway.ts')
const enGateway = read('src/lib/i18n/locales/en/settings.gateway.ts')

describe('residual settings explanation tiers', () => {
  it('moves the account summary onto the identity row and keeps quota facts', () => {
    assert.doesNotMatch(account, /settings-page-intro|<SettingsHint/)
    assert.match(account, /FormFieldGroup hint=\{passwordHint\}/)
    assert.doesNotMatch(account, /settings-section-preview">\{passwordHint\}/)
    assert.match(
      account,
      /formatAccountLabel\(account\)[\s\S]*settings-section-title">\{headerTitle\}/,
    )
    assert.doesNotMatch(zhSettings, /settings\.cloud\.account\.summary':\s*'\{email\}/)
    assert.match(zhSettings, /剩余 \{remaining\}/)
    assert.match(zhSettings, /settings\.cloud\.account\.pointsClaim':\s*'获取额度'/)
    assert.doesNotMatch(zhSettings, /获取积分|账号积分|查看积分/)
    assert.match(enSettings, /\{remaining\} credits left/)
    assert.match(account, /settings\.cloud\.account\.deleteConfirm/)
    assert.match(account, /cloudDeleteAccount\(/)
  })

  it('keeps sign-out and account deletion in the last danger group', () => {
    // Anchor on the signed-in header and the signed-out block, not on the first
    // `if (account)`: row handlers inside the groups use that guard too.
    const signedIn = account.slice(
      account.indexOf("t('settings.cloud.account.signedIn')"),
      account.indexOf('{!account ? ('),
    )
    const groups = [...signedIn.matchAll(/<SettingsGroup[\s\S]*?<\/SettingsGroup>/g)]
    assert.ok(groups.length >= 2)
    const last = groups[groups.length - 1][0]
    const logoutGroup = groups[groups.length - 2][0]
    assert.match(logoutGroup, /settings\.cloud\.account\.logout[\s\S]*cloudLogout\(/)
    assert.doesNotMatch(logoutGroup, /\bdanger\b/)
    assert.match(last, /settings\.cloud\.account\.delete[\s\S]*danger[\s\S]*setConfirmDelete\(true\)/)
    assert.doesNotMatch(groups[0][0], /cloudLogout\(|setConfirmDelete\(true\)/)
  })

  it('puts password constraints on a row line and leaves form hints on field-hint', () => {
    assert.match(account, /FormFieldGroup hint=\{passwordHint\}/)
    assert.match(account, /settings\.online\.selfhost\.loginHint/)
    assert.match(account, /settings\.cloud\.account\.passwordHint/)
    assert.doesNotMatch(account, /settings-section-preview">\{passwordHint\}/)
    assert.match(
      phoneForms,
      /settings-section-preview">\s*\{t\('settings\.cloud\.account\.passwordHint'\)\}/,
    )
    assert.doesNotMatch(phoneForms, /FormFieldGroup hint=/)
    assert.match(formGroup, /className="field-hint form-field-group-hint"/)
    assert.match(invite, /<FormFieldGroup>/)
    assert.doesNotMatch(invite, /FormFieldGroup hint=/)
    assert.match(account, /<Notice>\{t\('settings\.online\.err\.offline'\)\}<\/Notice>/)
    assert.doesNotMatch(account, /field-hint[\s\S]*settings\.common\.loading/)
    assert.match(account, /<SettingsPendingRow/)
    assert.doesNotMatch(
      account,
      /settings-section-preview">\{t\('settings\.common\.loading'\)\}/,
    )
  })

  it('streams catalog exports and keeps settings consequences off field-hint', () => {
    assert.doesNotMatch(backup, /field-hint|settings-page-intro|<SettingsHint/)
    const exportPanel = read('src/components/LocalDataSettingsPanel.tsx')
    assert.match(exportPanel, /saveBinaryBackup\(/)
    assert.doesNotMatch(exportPanel, /JSON\.stringify\((filtered|exportDoc)\)/)
    assert.doesNotMatch(slots, /field-hint|settings-page-intro|<SettingsHint|\bhint=/)
    assert.match(slots, /footer=\{t\('settings\.modelSlots\.hint'\)\}/)
    assert.match(slots, /settings\.modelSlots\.desktopOnly/)
    assert.match(slots, /kind: 'error'/)
    assert.match(slots, /className=\{notice\.kind === 'error' \? 'settings-error'/)
    assert.doesNotMatch(network, /field-hint|settings-page-intro|<SettingsHint/)
    assert.match(network, /hint=\{t\('settings\.networkAudit\.blockHint'\)\}/)
    assert.match(network, /settings\.networkAudit\.empty/)
  })

  it('leaves the root account row untitled', () => {
    assert.doesNotMatch(identity, /SettingsGroup|settings-group-title/)
    assert.match(settingsView, /<SettingsGroup>\s*<OnlineIdentityCard/)
    assert.doesNotMatch(
      settingsView,
      /<SettingsGroup[^>\n]*title=[^>]*>\s*<OnlineIdentityCard/,
    )
  })

  it('uses the missing notice only for missing or unavailable copy, in full sentences', () => {
    assert.match(missing, /settings-page-intro/)
    const allowed = [
      'settings.ai.byok.hintNoOfficial',
      'settings.ai.provider.missing',
      'settings.ai.provider.modelMissing',
      'settings.ai.provider.needOnline',
      'settings.modules.missing',
    ]
    const found = new Set<string>()
    for (const file of [
      ...walkTsx(join(root, 'src/components')),
      ...walkTsx(join(root, 'src/views')),
    ]) {
      if (file.endsWith('SettingsMissingNotice.tsx')) continue
      const source = readFileSync(file, 'utf8')
      if (!source.includes('SettingsMissingNotice')) continue
      for (const match of source.matchAll(
        /SettingsMissingNotice message=\{(?:ctx\.)?t\('([^']+)'\)\}/g,
      )) {
        found.add(match[1])
      }
    }
    assert.deepEqual([...found].sort(), [...allowed].sort())
    const sentences: Array<[string, string]> = [
      [zhSettings, 'settings.ai.byok.hintNoOfficial'],
      [zhSettings, 'settings.ai.provider.missing'],
      [zhSettings, 'settings.ai.provider.modelMissing'],
      [zhSettings, 'settings.ai.provider.needOnline'],
      [zhGateway, 'settings.modules.missing'],
      [enSettings, 'settings.ai.byok.hintNoOfficial'],
      [enSettings, 'settings.ai.provider.missing'],
      [enSettings, 'settings.ai.provider.modelMissing'],
      [enSettings, 'settings.ai.provider.needOnline'],
      [enGateway, 'settings.modules.missing'],
    ]
    for (const [source, key] of sentences) {
      const value = localeValue(source, key)
      assert.match(value, /[。.]$/, key)
      assert.doesNotMatch(value, /!/, key)
    }
  })
})
