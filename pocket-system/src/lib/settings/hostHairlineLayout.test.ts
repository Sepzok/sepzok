import { readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')

function read(rel: string) {
  return readFileSync(join(root, rel), 'utf8')
}

describe('host hairline lists', () => {
  it('keeps discover nearby groups full-bleed', () => {
    const settings = readSettingsCss()
    const library = readLibraryCss()
    assert.match(library, /\.host-page\s*\{[^}]*padding-left:\s*0/)
    assert.match(
      settings,
      /\.page\.discover-page \.settings-stack > \.settings-group/,
    )
    assert.match(
      settings,
      /\.page\.discover-page \.settings-stack > \.settings-group,\s*\n\s*\.page\.discover-page \.settings-stack > \.settings-group-card \{\s*\n\s*margin-inline:\s*0/,
    )
  })

  it('insets settings groups from the page edge', () => {
    const settings = readSettingsCss()
    const view = read('views/SettingsView.tsx')
    // Root and subpages share ONE width rule (same selector list).
    assert.match(
      settings,
      /\.page\.settings-page\.host-page > \.settings-groups,\s*\n\.settings-subpage-body \{[^}]*max-width:\s*720px[^}]*margin-inline:\s*auto[^}]*padding-inline:\s*var\(--space-4\)/s,
    )
    // The stack must not add a second inset (would be 32px vs the root's 16px).
    assert.match(
      settings,
      /\.page\.settings-page \.settings-stack \{[^}]*padding-inline:\s*0/s,
    )
    assert.doesNotMatch(
      settings,
      /\.page\.settings-page \.settings-stack \{[^}]*padding-inline:\s*var\(--space-4\)/s,
    )
    assert.doesNotMatch(settings, /\.settings-subpage-body \.settings-stack \{/)
    assert.match(
      settings,
      /\.page\.settings-page \.settings-stack > \.settings-group,\s*\n\s*\.page\.settings-page \.settings-stack > \.settings-group-card \{\s*\n\s*margin-inline:\s*0/,
    )
    assert.doesNotMatch(
      settings,
      /\.page\.settings-page \.settings-stack > \.settings-group[^}]*margin-inline:\s*calc\(-1 \* var\(--space-4\)\)/s,
    )
    assert.match(view, /className="settings-groups"/)
    assert.match(view, /<SettingsSubPage/)
    const permissions = read('components/LibraryPermissionsPage.tsx')
    assert.match(permissions, /<SettingsSubPage/)
    assert.match(permissions, /settings-stack/)
    assert.doesNotMatch(permissions, /margin-inline:\s*calc\(-1/)
  })

  it('keeps settings search custom and capability checks single-column on phones', () => {
    const settings = readSettingsCss()
    const view = read('views/SettingsView.tsx')
    assert.match(view, /className="settings-search-input"/)
    assert.match(view, /className="settings-search-clear"/)
    assert.match(settings, /\.settings-search-clear \{[^}]*appearance:\s*none/s)
    assert.match(
      settings,
      /@media \(max-width: 520px\) \{[\s\S]*\.settings-check-grid,[\s\S]*grid-template-columns:\s*1fr/,
    )
  })

  it('wraps gateway connection lists in SettingsGroup without a stroke card', () => {
    const panel = read('components/GatewaySettingsPanel.tsx')
    const css = readStyleBundle('src/styles/shell-nav.css')
    assert.match(panel, /SettingsGroupItem/)
    // Hint text sits on the same SettingsGroup; the wrap is the contract.
    assert.match(panel, /\{onOpenHostPlugins \? \(\s*<SettingsGroup[\s>]/)
    assert.match(panel, /settings\.gateway\.packages\.official/)
    assert.match(panel, /settings\.gateway\.agent\.revokeAll/)
    assert.match(panel, /AppPickOverlay/)
    assert.match(panel, /settings\.gateway\.appGrant\.permissionsTitle/)
    assert.match(panel, /settings\.gateway\.appGrant\.done/)
    assert.doesNotMatch(panel, /gateway-app-pick-grid/)
    assert.doesNotMatch(panel, /home-preset-card/)
    assert.doesNotMatch(panel, /<div className="gateway-connections">/)
    assert.match(css, /\.gateway-connection-card\s*\{[^}]*border:\s*none/)
    assert.doesNotMatch(
      css,
      /\.gateway-connection-card\s*\{[^}]*border:\s*1px solid/,
    )
  })

  it('groups host plugins with hairline rows instead of stroked cards', () => {
    const panel = read('components/HostPluginsSettingsPanel.tsx')
    const css = readSettingsCss() + read('styles/settings-plugins.css')
    assert.match(panel, /<SettingsGroup/)
    assert.doesNotMatch(panel, /gateway-connection-card/)
    assert.match(
      css,
      /\.settings-group-card \.host-plugin-tree-node \+ \.host-plugin-tree-node/,
    )
    assert.match(
      css,
      /\.settings-group-card \.host-plugin-tree-node > \.host-plugin-tree/,
    )
    assert.match(
      css,
      /\.host-plugin-variants\s*\{[^}]*border-block-start:\s*1px solid var\(--glass-divider\)/,
    )
    assert.doesNotMatch(css, /\.host-plugin-card--variant\s*\{[^}]*border-style:\s*dashed/)
    assert.doesNotMatch(css, /\.host-plugin-variants\s*\{[^}]*border:\s*1px dashed/)
  })

  it('uses hairline rows inside settings group lists', () => {
    const css = readSettingsCss() + read('styles/settings-rows.css')
    assert.match(
      css,
      /\.settings-group-card > :is\([\s\S]*\.settings-nav-row[\s\S]*border:\s*none/,
    )
    assert.match(css, /min-height:\s*52px/)
    const keyboard = read('components/KeyboardSettingsSection.tsx')
    assert.match(keyboard, /className="settings-stack"/)
    assert.doesNotMatch(keyboard, /className="settings-groups"/)
    const createPrefs = read('components/CreatePrefsSettingsPage.tsx')
    assert.match(createPrefs, /className="settings-stack"/)
    assert.match(createPrefs, /SettingsToggleRow/)
    const feedback = read('components/online-settings/HelpFeedbackPanel.tsx')
    assert.doesNotMatch(feedback, /<div className="settings-group-card">/)
    assert.match(feedback, /<SettingsGroup>/)
    const shellNav = readStyleBundle('src/styles/shell-nav.css')
    assert.match(
      shellNav,
      /\.modal\.host-dialog-modal \.modal-actions \.btn:hover:not\(:disabled\)/,
    )
    const modules = read('components/CapabilityModulesPanel.tsx')
    assert.match(modules, /className="settings-stack"/)
    const perms = read('components/LibraryPermissionsPage.tsx')
    assert.match(perms, /library\.permissions\.revokeAll/)
    assert.match(perms, /<SettingsGroup>\s*<SettingsActionRow[\s\S]*revokeAll/s)
  })

  it('drops unused stroked journal item CSS and keeps the hairline list', () => {
    const page = read('components/online-settings/OnlineJournalPage.tsx')
    const css = readSettingsCss()
    assert.match(page, /<SettingsGroup>[\s\S]*help-journal-list/)
    assert.doesNotMatch(page, /settings-group-card help-journal-list/)
    assert.match(page, /help-journal-item/)
    assert.doesNotMatch(page, /issue-journal-item/)
    assert.doesNotMatch(css, /\.issue-journal-item\s*\{/)
    assert.doesNotMatch(css, /\.issue-journal-list\s*\{/)
    assert.match(css, /\.help-journal-item \+ \.help-journal-item/)
  })
})
