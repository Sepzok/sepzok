import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'AppPickOverlay.tsx'), 'utf8')
const css = readFileSync(join(here, '../styles/in-use-home.css'), 'utf8')

describe('AppPickOverlay', () => {
  it('pages the grid with the apps-page screen pager', () => {
    assert.match(src, /export type AppPickItem/)
    assert.match(src, /export function AppPickOverlay/)
    assert.match(src, /LibraryAppsScreenPager/)
    assert.match(src, /buildAppScreenCells/)
    assert.match(src, /includeDraft:\s*false/)
    assert.match(src, /data-apps-screen-frame/)
    assert.match(src, /app-pick-apps-frame/)
    assert.match(src, /app-pick-list/)
    assert.match(src, /loadLibraryAppLayout/)
    assert.match(css, /\.app-pick-apps-frame/)
    assert.match(css, /\.app-pick-overlay\.is-grid \.modal-body/)
    assert.doesNotMatch(src, /AppListRow/)
    assert.doesNotMatch(src, /PocketApp\[\]/)
    assert.doesNotMatch(src, /app-pick-grid/)
    assert.doesNotMatch(css, /\.app-pick-grid\s*\{/)
  })

  it('defaults to single-select and lets the caller opt into multi-select', () => {
    assert.match(src, /multiple\s*=\s*false/)
    assert.match(src, /onPick:\s*\(apps:\s*T\[\]\)\s*=>\s*void/)
    assert.match(src, /defaultSelectedIds\?:/)
    assert.match(src, /selectMode=\{multiple\}/)
    assert.match(src, /onConfirm=\{multiple \?/)
    assert.match(src, /if \(!multiple\) \{\s*onPick\(\[app\]\)/)
    assert.match(src, /chrome\.appPick\.selectAll/)
    assert.match(src, /chrome\.appPick\.selectNone/)
    assert.doesNotMatch(src, /onPick:\s*\(app:\s*T\)\s*=>/)
    assert.doesNotMatch(src, /selectMode=\{true\}/)
    assert.doesNotMatch(src, /onConfirm=\{confirmMultiple\}/)
    assert.doesNotMatch(src, /onPick\(app\)/)
  })
})
