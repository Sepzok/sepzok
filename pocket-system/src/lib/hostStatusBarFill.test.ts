import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import { readLibraryCss } from '../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { registerCastBridge, type CastBridge } from './castBridge.ts'
import { hostGroupedSheet, hostStatusBarFillMode } from './hostStatusBarFill.ts'
import type { AppView } from '../types.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('hostStatusBarFillMode', () => {
  it('keeps wallpaper strip only on home/scene', () => {
    assert.equal(hostStatusBarFillMode('home'), 'wallpaper')
    assert.equal(hostStatusBarFillMode('scene'), 'wallpaper')
  })

  it('uses chrome fill on opaque host surfaces, including grouped sheets', () => {
    const chromeViews: AppView[] = [
      'library',
      'discover',
      'studio',
      'run',
      'draw',
      'voxel',
      'settings',
      'onboarding',
      'invite',
    ]
    for (const view of chromeViews) {
      assert.equal(hostStatusBarFillMode(view), 'chrome', view)
    }
  })

  it('marks every .page.settings-page view as the grouped sheet', () => {
    assert.equal(hostGroupedSheet('settings'), true)
    assert.equal(hostGroupedSheet('display-cast'), false)
    const drop = registerCastBridge({
      hostViewId: 'display-cast',
      DisplayCastView: () => null,
      setDisplayCastIntent: () => {},
      beginDisplayCast: () => ({}),
      finishDisplayCast: () => {},
      peekDisplayCastIntent: () => ({}),
      classifyDisplayScanPayload: () => ({ kind: 'unknown' }),
    } as CastBridge)
    assert.equal(hostGroupedSheet('display-cast'), true)
    drop()
    assert.equal(hostGroupedSheet('display-cast'), false)
    for (const view of ['home', 'library', 'studio', 'discover', 'scene'] as const) {
      assert.equal(hostGroupedSheet(view), false, view)
    }
    const src = join(here, '..')
    const pages: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name.startsWith('.')) continue
        const path = join(dir, name)
        if (statSync(path).isDirectory()) {
          walk(path)
          continue
        }
        if (!name.endsWith('.tsx')) continue
        if (/page settings-page(?!-)/.test(readFileSync(path, 'utf8'))) {
          pages.push(name)
        }
      }
    }
    walk(src)
    pages.sort()
    assert.deepEqual(pages, ['SettingsView.tsx'])
  })
})

describe('host status-bar fill CSS contract', () => {
  it('paints chrome strips from the sheet token, once', () => {
    const css = readStyleBundle(join(here, '../styles/host-chrome.css'))
    const chromeStart = css.indexOf(
      "html[data-host-wallpaper] .app-shell[data-status-bar-fill='chrome']",
    )
    assert.ok(chromeStart >= 0)
    const chromeBlock = css.slice(chromeStart, css.indexOf('}', chromeStart))
    assert.match(chromeBlock, /var\(--pocket-status-bar-bg,\s*var\(--host-sheet-bg\)\)/)
    assert.match(
      chromeBlock,
      /linear-gradient\(\s*var\(--pocket-status-bar-bg,\s*var\(--host-sheet-bg\)\),\s*var\(--pocket-status-bar-bg,\s*var\(--host-sheet-bg\)\)\s*\)\s+bottom/,
    )
    assert.doesNotMatch(chromeBlock, /--color-bg-elevated|--color-bg[^-]/)
    const noDockStart = css.indexOf(
      "html[data-host-wallpaper] .app-shell:not(.has-bottom-nav)[data-status-bar-fill='chrome']",
    )
    const noDockBlock = css.slice(noDockStart, css.indexOf('}', noDockStart))
    assert.match(noDockBlock, /--host-sheet-bottom:\s*max\(var\(--safe-bottom/)
    assert.doesNotMatch(noDockBlock, /background|linear-gradient/)
    assert.doesNotMatch(css, /data-status-bar-fill='canvas'/)
    assert.equal(
      css.match(/--host-sheet-bg:\s*var\(--color-bg-elevated\)/g)?.length,
      1,
    )
    // The grouped (settings) sheet color lives with the settings styles, once.
    assert.equal(css.match(/--host-sheet-bg:\s*var\(--color-bg\)/g)?.length, undefined)
    assert.equal(
      readSettingsCss().match(/--host-sheet-bg:\s*var\(--color-bg\)/g)?.length,
      1,
    )
    // Must not use :has on app-shell (pager keeps neighbors mounted).
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper\][^{]*\.app-shell:has\(/,
    )
  })

  it('grouped sheet color is one assignment shared by shell and page', () => {
    const css = readStyleBundle(join(here, '../styles/host-chrome.css'))
    const settings = readSettingsCss()
    assert.match(
      settings,
      /\.app-shell\.settings-surface\s*,\s*\.page\.settings-page\s*\{[^}]*--host-sheet-bg:\s*var\(--color-bg\)/s,
    )
    const sheetStart = css.indexOf(
      'html[data-host-wallpaper] .host-page:not(.in-use-home)',
    )
    const sheetSelectors = css.slice(sheetStart, css.indexOf('{', sheetStart))
    assert.match(sheetSelectors, /\.page\.settings-page/)
    const sheetBlock = css.slice(sheetStart, css.indexOf('}', sheetStart))
    assert.match(sheetBlock, /background:\s*var\(--host-sheet-bg\)/)
    assert.doesNotMatch(sheetBlock, /background:\s*var\(--color-bg\)/)
    assert.match(
      settings,
      /\.page\.settings-page\s*\{[^}]*background:\s*var\(--host-sheet-bg,\s*var\(--color-bg\)\)/s,
    )
    assert.doesNotMatch(settings, /\.settings-nav-bar\s*\{/)
    assert.doesNotMatch(settings, /\.settings-nav-bar-title\s*\{/)
    const library = readLibraryCss()
    assert.match(library, /\.host-page-head\s*,\s*\.settings-nav-bar\s*\{/)
    assert.match(
      library,
      /\.host-page-title\s*,\s*\.settings-nav-bar-title\s*\{/,
    )
    const headStart = library.indexOf('.host-page-head,\n.settings-nav-bar {')
    assert.ok(headStart >= 0)
    const headBlock = library.slice(headStart, library.indexOf('}', headStart))
    assert.doesNotMatch(headBlock, /border-bottom|background\s*:/)
  })

  it('AppShellFrame wires data-status-bar-fill from hostStatusBarFillMode', () => {
    const frame = readFileSync(
      join(here, '../components/AppShellFrame.tsx'),
      'utf8',
    )
    assert.match(frame, /data-status-bar-fill=\{statusBarFill\}/)
    assert.match(frame, /statusBarFill:\s*HostStatusBarFillMode/)
    assert.match(frame, /settingsSurface \? 'settings-surface'/)
    const app = readAppSource()
    assert.match(app, /hostStatusBarFillMode\(view\)/)
    assert.match(app, /settingsSurface=\{hostGroupedSheet\(view\)\}/)
  })

  it('parked bottom-tab-bar-slot overrides display:contents so dock stays invisible', () => {
    const frame = readFileSync(
      join(here, '../components/AppShellFrame.tsx'),
      'utf8',
    )
    assert.match(frame, /hidden=\{!showNav\}/)
    assert.match(frame, /inert=\{!showNav \? true : undefined\}/)
    const orbit = readStyleBundle(join(here, '../styles/shell-nav.css'))
    assert.match(
      orbit,
      /\.bottom-tab-bar-slot\[hidden\]\s*\{[^}]*display:\s*none\s*!important/,
    )
  })

  it('library sticky head uses the sheet token under wallpaper', () => {
    const css = readLibraryCss()
    assert.match(
      css,
      /html\[data-host-wallpaper\]\s+\.library-store\.host-page\s+\.host-page-head[\s\S]*?background:\s*var\(--host-sheet-bg\)/,
    )
  })
})
