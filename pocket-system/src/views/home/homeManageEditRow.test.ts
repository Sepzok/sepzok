import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readInUseHomeViewSource } from './readInUseHomeViewSource.mjs'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('home manage edit row', () => {
  it('sits in the device bar and does not reuse the library icon badge', () => {
    const homeView = readInUseHomeViewSource()
    const session = read('./HomeManageSession.tsx')
    const iconCell = read('../../components/LibraryAppsIconCell.tsx')
    const infoBar = read('../../components/HostHomeInfoBar.tsx')
    const manageCss = read('../../styles/home-manage.css')
    const homeCss = read('../../styles/in-use-home.css')
    const infoAt = homeView.indexOf('<HostHomeInfoBar')
    const stackAt = homeView.indexOf('home-manage-stack')
    const barEnd = homeView.indexOf('/>', infoAt)
    assert.ok(infoAt > 0 && stackAt > barEnd)
    assert.match(homeView.slice(infoAt, barEnd), /editActions=\{[\s\S]*manage\.chrome/)
    assert.doesNotMatch(homeView.slice(stackAt, stackAt + 400), /manage\.chrome/)
    assert.match(infoBar, /host-home-info-edit/)
    assert.match(infoBar, /host-home-info-shell--editing/)
    assert.match(infoBar, /if \(editActions\) return/)
    assert.match(
      homeCss,
      /\.host-home-info-shell--editing \.host-home-info-devices\s*\{[^}]*min-width:\s*0/s,
    )
    assert.match(
      homeCss,
      /\.host-home-info-shell--editing \.host-home-info-device-btn\s*\{[^}]*max-width:\s*min\(11rem,\s*100%\)/s,
    )
    assert.doesNotMatch(homeCss, /\.home-manage-chrome\s*\{/)
    assert.doesNotMatch(homeCss, /safe-top[\s\S]{0,80}\.home-manage-chrome/)
    assert.match(
      homeView,
      /manageMark=\{[\s\S]*manageSession && !manageSession\.selectMode \? 'home' : undefined/,
    )
    assert.match(iconCell, /manageMark !== 'home'/)
    assert.match(iconCell, /is-home-edit/)
    assert.match(manageCss, /\.home-manage-chrome\s*\{[^}]*position:\s*static/s)
    assert.match(manageCss, /\.home-manage-chrome\s*\{[^}]*top:\s*auto/s)
    assert.match(manageCss, /\.home-manage-chrome\s*\{[^}]*pointer-events:\s*auto/s)
    assert.doesNotMatch(manageCss, /safe-top/)
    assert.match(manageCss, /\.home-manage-chrome\s*\{[^}]*min-height:\s*44px/s)
    assert.match(manageCss, /\.home-manage-chrome\s*\{[^}]*padding:\s*0;/s)
    assert.match(
      manageCss,
      /\.apps-icon-cell\.is-home-edit \.app-icon-badge[\s\S]*?transform:\s*scale\(0\.94\)/,
    )
    assert.match(session, /home-manage-text-btn/)
    assert.match(session, /data-testid="home-manage-hint"/)
    assert.match(session, /library\.apps\.manage\.tapIcon/)
    assert.match(session, /!selectMode \? \([\s\S]*home-manage-hint/)
    assert.match(manageCss, /\.home-manage-hint\s*\{[^}]*text-overflow:\s*ellipsis/s)
    assert.match(manageCss, /\.home-manage-hint\s*\{[^}]*min-width:\s*0/s)
    assert.doesNotMatch(session, /home-manage-chrome-actions[\s\S]{0,500}<Button/)
    assert.match(
      manageCss,
      /\.home-manage-category-chips \.library-category-chip\s*\{[^}]*background-color:\s*var\(--glass-chip-bg\)/s,
    )
    assert.match(
      manageCss,
      /\.home-manage-category-chips \.library-category-chip\s*\{[^}]*min-width:\s*var\(--glass-chip-min-width\)/s,
    )
    assert.match(
      manageCss,
      /\.home-manage-category-chips \.library-category-chip\s*\{[^}]*text-overflow:\s*ellipsis/s,
    )
    assert.match(manageCss, /\.home-manage-text-btn\s*\{[^}]*min-width:\s*3\.5rem/s)
    assert.match(session, /library\.toolbar\.categories/)
    assert.match(session, /aria-label=\{[\s\S]*hideCategories[\s\S]*showCategories/)
    assert.doesNotMatch(
      manageCss,
      /\.home-manage-category-chips \.library-category-chip\s*\{[^}]*--color-bg-elevated/,
    )
    assert.match(
      manageCss,
      /\.home-manage-batch-bar\s*\{[^}]*background-color:\s*var\(--glass-control-bg\)/s,
    )
    assert.match(
      manageCss,
      /\.home-manage-batch-bar \.btn\s*\{[^}]*background:\s*transparent/s,
    )
  })
})
