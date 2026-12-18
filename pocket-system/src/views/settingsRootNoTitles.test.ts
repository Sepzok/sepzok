import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const source = readFileSync(new URL('./SettingsView.tsx', import.meta.url), 'utf8')

describe('settings root menu has no visible group titles', () => {
  it('renders root groups without a title prop', () => {
    const rootGroup = source.match(/settingsRootGroups\(\{[\s\S]*?<\/SettingsGroup>/)?.[0] ?? ''
    assert.ok(rootGroup.includes('<SettingsGroup'), 'root group block not found')
    assert.doesNotMatch(rootGroup, /<SettingsGroup[\s\S]*?\btitle=/)
  })

  it('keeps the group name as the accessible label', () => {
    assert.match(
      source,
      /<SettingsGroup\s+key=\{group\.id\}\s+ariaLabel=\{t\(SETTINGS_ROOT_GROUP_TITLE\[group\.id\]\)\}/,
    )
  })
})
