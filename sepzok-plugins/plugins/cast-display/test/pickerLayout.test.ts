import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))

describe('display-cast app picker layout', () => {
  it('opens the shared paged app picker instead of an inline grid', () => {
    const view = readFileSync(join(here, '../web/DisplayCastView.tsx'), 'utf8')
    const css = readFileSync(join(here, '../web/DisplayCastView.css'), 'utf8')
    const overlay = readFileSync(
      join(here, '../../../src/components/AppPickOverlay.tsx'),
      'utf8',
    )
    const pager = readFileSync(
      join(here, '../../../src/components/LibraryAppsScreenPager.tsx'),
      'utf8',
    )
    assert.match(view, /AppPickOverlay/)
    assert.match(view, /filterActiveApps/)
    assert.match(view, /setPickAppOpen\(true\)/)
    assert.match(view, /sendApp\(app\)/)
    assert.doesNotMatch(view, /sendApp\(app, 'repair'\)/)
    assert.doesNotMatch(view, /DisplayCastAppGrid/)
    assert.doesNotMatch(view, /LibraryAppsScreenPager/)
    assert.doesNotMatch(view, /buildAppScreenCells/)
    assert.doesNotMatch(view, /step === 'pick-app'/)
    assert.doesNotMatch(view, /'pick-app'/)
    assert.doesNotMatch(view, /pick-repair/)
    assert.doesNotMatch(view, /actionRepair/)
    assert.doesNotMatch(view, /display-cast-apps-frame/)
    assert.doesNotMatch(view, /className="apps-icon-grid display-cast-apps"/)
    assert.doesNotMatch(view, /className="display-cast-app"/)
    assert.match(overlay, /LibraryAppsScreenPager/)
    assert.match(overlay, /buildAppScreenCells/)
    assert.match(overlay, /data-apps-screen-frame/)
    assert.match(view, /settings-page/)
    assert.match(view, /SettingsSubPage/)
    assert.match(view, /SettingsGroup/)
    assert.match(view, /SettingsActionRow/)
    assert.match(view, /step === 'lan-wait-pc'/)
    assert.match(view, /step === 'wait-approve'/)
    assert.match(view, /className="display-cast-match"/)
    assert.match(view, /formatDisplayLanCode\(lanCode\)/)
    assert.match(view, /\{matchCode\}/)
    assert.match(css, /\.display-cast-match\s*\{[^}]*color:\s*var\(--color-text\)/)
    assert.match(css, /\.display-cast-match\s*\{[^}]*overflow-wrap:\s*anywhere/)
    assert.doesNotMatch(css, /\.display-cast-match\s*\{[^}]*overflow:\s*hidden/)
    assert.doesNotMatch(css, /\.display-cast-apps-frame/)
    assert.doesNotMatch(css, /\.display-cast\.is-picking/)
    assert.doesNotMatch(css, /\.page\.display-cast\s*\{/)
    assert.match(
      css,
      /\.page\.settings-page\.display-cast\s*\{[\s\S]*height:\s*100%/,
    )
    assert.match(
      readFileSync(join(here, '../../../src/App.tsx'), 'utf8'),
      /const immersive =[\s\S]*?isCastDisplayView\(view\)/,
    )
    assert.doesNotMatch(css, /oklch\(97%/)
    assert.doesNotMatch(css, /border:\s*1px solid oklch/)
    assert.match(css, /\.display-cast-progress-track\s*\{[^}]*var\(--depth-inset\)/)
    assert.match(
      pager,
      /closest\('\.shell-pager-pane'\)\s*\?\?\s*host\.closest\('\[data-apps-screen-frame\]'\)/,
    )
  })
})
