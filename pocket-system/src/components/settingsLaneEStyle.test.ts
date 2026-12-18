import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

/** Lane E settings pages: explanation tier contract. */
const files: Record<string, string> = {
  gateway: readFileSync(new URL('./GatewaySettingsPanel.tsx', import.meta.url), 'utf8'),
  harness: readFileSync(
    new URL('../../plugins/harness-official/web/HarnessSettingsPanel.tsx', import.meta.url),
    'utf8',
  ),
  studio: readFileSync(
    new URL('../../plugins/studio-harness/web/StudioHarnessSettingsPanel.tsx', import.meta.url),
    'utf8',
  ),
  developer: readFileSync(new URL('./DeveloperSettingsPanel.tsx', import.meta.url), 'utf8'),
  sessions: readFileSync(new URL('./SessionInspectorPanel.tsx', import.meta.url), 'utf8'),
  appAccess: readFileSync(
    new URL('../../plugins/studio-agent/web/AppAccessSettingsPanel.tsx', import.meta.url),
    'utf8',
  ),
  hostPlugins: readFileSync(new URL('./HostPluginsSettingsPanel.tsx', import.meta.url), 'utf8'),
  modules: readFileSync(new URL('./CapabilityModulesPanel.tsx', import.meta.url), 'utf8'),
  developerHub: readFileSync(
    new URL('../views/settings/pages/DeveloperHubSettingsPage.tsx', import.meta.url),
    'utf8',
  ),
}

function groupOpenTags(source: string): string[] {
  return source.match(/<SettingsGroup\b[\s\S]*?>/g) ?? []
}

describe('Lane E settings explanation tiers', () => {
  it('does not use a page intro or a lone SettingsHint row', () => {
    for (const [name, source] of Object.entries(files)) {
      assert.doesNotMatch(source, /settings-page-intro/, name)
      assert.doesNotMatch(source, /settings-intro-with-hint/, name)
      const isolated = groupOpenTags(source).filter(
        (tag) => /\bhint=/.test(tag) && !/\btitle=/.test(tag),
      )
      assert.deepEqual(isolated, [], `${name} SettingsGroup hint without a title`)
    }
  })

  it('does not use field-hint; module failures stay an error line', () => {
    for (const [name, source] of Object.entries(files)) {
      assert.doesNotMatch(source, /field-hint/, name)
    }
    assert.match(files.modules, /className="settings-error"/)
  })

  it('keeps gateway, grant, and reset consequences on the page', () => {
    assert.match(files.gateway, /footer=\{t\('settings\.gateway\.mcp\.hint'\)\}/)
    assert.match(files.gateway, /footer=\{[\s\S]*settings\.gateway\.pair\.transport\.hint/)
    assert.match(files.gateway, /settings\.gateway\.serviceUrl\.hint/)
    assert.match(
      files.gateway,
      /title=\{t\('settings\.gateway\.packages\.sources'\)\}[\s\S]*hint=\{t\('settings\.gateway\.packages\.hint'\)\}/,
    )
    assert.match(files.gateway, /settings\.gateway\.agent\.revokeAll[\s\S]*danger/)
    assert.match(
      files.gateway,
      /footer=\{!paired \? t\('settings\.gateway\.hub\.needPair'\) : undefined\}/,
    )
    assert.match(files.gateway, /footer=\{t\('settings\.gateway\.hub\.needPairFirst'\)\}/)
    assert.match(files.gateway, /footer=\{t\('settings\.gateway\.appGrant\.empty'\)\}/)
    assert.match(files.appAccess, /footer=\{t\('settings\.appAccess\.hint'\)\}/)
    assert.match(files.appAccess, /footer=\{t\('settings\.appAccess\.empty'\)\}/)
    assert.match(files.developer, /footer=\{t\('settings\.resetAll\.hint'\)\}/)
    assert.match(files.developer, /hint=\{t\('settings\.devMode\.hint'\)\}/)
    assert.doesNotMatch(files.developer, /settings\.appLog\.hint/)
  })

  it('keeps long harness and session copy on a titled hint, not a page lead', () => {
    assert.match(
      files.harness,
      /title=\{t\('settings\.harness\.about'\)\}[\s\S]*hint=\{t\('settings\.harness\.hint'\)\}/,
    )
    assert.match(files.harness, /footer=\{t\('settings\.harness\.rules\.empty'\)\}/)
    assert.match(files.harness, /footer=\{t\('settings\.harness\.sessions\.empty'\)\}/)
    assert.match(
      files.sessions,
      /title=\{t\('settings\.sessions\.about'\)\}[\s\S]*hint=\{t\('settings\.sessions\.hint'\)\}/,
    )
    assert.match(files.sessions, /preview=\{t\('settings\.sessions\.sendHint'\)\}/)
    assert.doesNotMatch(files.studio, /settings\.studioHarness\.lead/)
    assert.match(files.studio, /footer=\{t\('settings\.studioHarness\.byStyleLead'\)\}/)
    assert.match(files.studio, /settings\.studioHarness\.pinnedApp/)
    assert.match(files.hostPlugins, /footer=\{t\('settings\.hostPlugins\.summary'/)
    assert.doesNotMatch(files.hostPlugins, /hint=\{t\('settings\.hostPlugins\.summary'/)
    assert.match(files.developerHub, /<SettingsGroup title=/)
  })
})

describe('Settings pages without page intro', () => {
  const pages = ['NetworkAuditSettingsPanel.tsx', 'ModelSlotsSection.tsx', 'LlmOnlineModulePanel.tsx', 'BackupCatalogPanel.tsx']
  for (const name of pages) {
    it(`${name} has no page intro or orphan hint`, () => {
      const source = readFileSync(new URL(`./${name}`, import.meta.url), 'utf8')
      assert.doesNotMatch(source, /settings-page-intro/)
      assert.doesNotMatch(source, /<SettingsHint\b/)
    })
  }
})
