import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '../../..')

/** Lane F settings surfaces. Shared primitives stay out of this list. */
const LANE_F = [
  'src/views/SettingsView.tsx',
  'src/views/settings/kernelPages.tsx',
  'plugins/storage-manager/web/storageSettingsBody.tsx',
  'src/views/settings/pages/AppUpdateSettingsPage.tsx',
  'src/views/settings/pages/AppUpdateAutoSettingsPage.tsx',
  'src/views/settings/pages/AppUpdateSourceSettingsPage.tsx',
  'src/views/settings/pages/AppVersionSettingsPage.tsx',
  'src/components/online-settings/HelpFeedbackPanel.tsx',
  'src/components/HelpDocsSettingsPage.tsx',
  'src/components/AppUpdatePanel.tsx',
  'src/components/AppUpdatePromptHost.tsx',
  'src/components/LocalDataSettingsPanel.tsx',
  'src/components/StorageManagerPanel.tsx',
  'src/components/AppBackupPanel.tsx',
  'src/components/LibraryPermissionsPage.tsx',
  'src/components/online-settings/MineLanPairPanel.tsx',
  'src/components/WallpaperSettingsPage.tsx',
  'src/components/CreatePrefsSettingsPage.tsx',
  'src/components/HomeAppearancePanel.tsx',
  'src/components/CreditsSettingsPage.tsx',
  'src/components/LicensesSettingsPage.tsx',
] as const

function readRepo(rel: string): string {
  return readFileSync(join(repo, rel), 'utf8')
}

/** Opening tags only. Brace depth keeps `>` inside props from ending the tag. */
function settingsGroupOpenings(source: string): string[] {
  const openings: string[] = []
  let from = 0
  const token = '<SettingsGroup'
  while (from < source.length) {
    const start = source.indexOf(token, from)
    if (start < 0) break
    const next = source[start + token.length]
    if (next === 'I') {
      from = start + token.length
      continue
    }
    let depth = 0
    let i = start
    for (; i < source.length; i++) {
      const ch = source[i]
      if (ch === '{') depth++
      else if (ch === '}') depth--
      else if (ch === '>' && depth === 0) {
        i++
        break
      }
    }
    openings.push(source.slice(start, i))
    from = i
  }
  return openings
}

describe('Lane F settings page tiers', () => {
  const sources = Object.fromEntries(
    LANE_F.map((rel) => [rel, readRepo(rel)]),
  ) as Record<(typeof LANE_F)[number], string>

  it('does not put a page blurb or a lone 说明 row on these pages', () => {
    for (const rel of LANE_F) {
      const src = sources[rel]
      assert.doesNotMatch(src, /settings-page-intro/, rel)
      assert.doesNotMatch(src, /settings-intro-with-hint/, rel)
      assert.doesNotMatch(src, /<SettingsHint\b/, rel)
    }
  })

  it('does not use field-hint; storage failures stay an error line', () => {
    for (const rel of LANE_F) {
      const src = sources[rel]
      assert.equal((src.match(/field-hint/g) ?? []).length, 0, rel)
    }
    assert.match(
      sources['src/components/StorageManagerPanel.tsx'],
      /className="settings-error"/,
    )
  })

  it('puts SettingsGroup hint only on a titled group', () => {
    for (const rel of LANE_F) {
      for (const opening of settingsGroupOpenings(sources[rel])) {
        if (!/\bhint=/.test(opening)) continue
        assert.match(opening, /\btitle=/, `${rel} hint without title:\n${opening}`)
      }
    }
  })

  it('keeps wallpaper restore in its own trailing actions block', () => {
    const page = sources['src/components/WallpaperSettingsPage.tsx']
    const blocks = [
      ...page.matchAll(/<div className="wallpaper-actions">([\s\S]*?)<\/div>/g),
    ]
    assert.equal(blocks.length, 2)
    assert.match(blocks[0][1], /variant="primary"/)
    assert.doesNotMatch(blocks[0][1], /variant="danger"/)
    assert.match(blocks[1][1], /variant="danger"/)
    assert.match(blocks[1][1], /settings\.wallpaper\.clear/)
    assert.doesNotMatch(page, /SettingsActionRow/)
  })

  it('shows create-pref remember copy once, as the first category footer', () => {
    const page = sources['src/components/CreatePrefsSettingsPage.tsx']
    assert.match(
      page,
      /footer=\{\s*catIndex === 0 \? t\('settings\.createPrefs\.rememberHint'\) : undefined\s*\}/,
    )
    assert.doesNotMatch(page, /hint=\{t\('settings\.createPrefs\.rememberHint'\)\}/)
  })

  it('keeps home appearance follow-display copy as a group footer', () => {
    const page = sources['src/components/HomeAppearancePanel.tsx']
    assert.match(page, /footer=\{t\('settings\.nav\.homeAppearance\.preview'\)\}/)
  })

  it('names every settings root group', () => {
    const view = sources['src/views/SettingsView.tsx']
    assert.match(view, /ariaLabel=\{t\(SETTINGS_ROOT_GROUP_TITLE\[group\.id\]\)\}/)
    assert.doesNotMatch(view, /title=\{t\(SETTINGS_ROOT_GROUP_TITLE/)
    const zh = readRepo('src/lib/i18n/locales/zh-CN/settings.ts')
    const en = readRepo('src/lib/i18n/locales/en/settings.ts')
    for (const id of ['general', 'ai', 'devices', 'privacy', 'advanced', 'about']) {
      assert.match(zh, new RegExp(`'settings\\.root\\.group\\.${id}':`))
      assert.match(en, new RegExp(`'settings\\.root\\.group\\.${id}':`))
    }
    assert.match(zh, /'settings\.update\.auto\.stateOn':/)
    assert.match(zh, /'settings\.update\.auto\.stateOff':/)
    assert.match(en, /'settings\.update\.auto\.stateOn':/)
    assert.match(en, /'settings\.update\.auto\.stateOff':/)
  })

  it('keeps update and local-backup consequence copy on the page', () => {
    const update = sources['src/components/AppUpdatePanel.tsx']
    assert.match(update, /footer=\{t\('settings\.update\.hint'\)\}/)
    assert.match(update, /footer=\{t\('settings\.update\.auto\.hint'\)\}/)
    assert.match(update, /footer=\{t\('settings\.update\.manifestUrl\.hint'\)\}/)
    assert.match(update, /footer=\{t\('settings\.update\.bridgeMissing'\)\}/)
    assert.doesNotMatch(update, /hint=\{t\('settings\.update/)
    assert.match(update, /settings\.update\.source\.host/)

    const local = sources['src/components/LocalDataSettingsPanel.tsx']
    assert.match(local, /footer=\{t\('settings\.localData\.hint'\)\}/)
    assert.match(local, /preview=\{t\('settings\.ai\.localData\.hint'\)\}/)
    assert.match(local, /danger/)
  })
})
