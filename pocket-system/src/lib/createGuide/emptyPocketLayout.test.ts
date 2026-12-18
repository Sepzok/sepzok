import { readComponentsCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('empty pocket action layout', () => {
  const empty = read('../../styles/empty-pocket.css')
  const home = read('../../styles/in-use-home.css')
  const remix = read('../../styles/home-remix.css')

  it('centers the empty canvas instead of stretching grid rows', () => {
    assert.match(
      home,
      /\.in-use-home--launcher \.apps-screen-pager,[\s\S]*?\.in-use-home--launcher \.empty-pocket\s*\{[^}]*flex:\s*1/s,
    )
    assert.match(
      home,
      /\.in-use-home--launcher \.home-remix\s*\{[^}]*flex:\s*0 1 auto[^}]*margin-top:\s*auto/s,
    )
    assert.doesNotMatch(
      home,
      /\.in-use-home--launcher \.home-remix\s*\{[^}]*margin-block:\s*auto/s,
    )
    assert.doesNotMatch(
      home,
      /\.in-use-home--launcher \.home-remix\s*\{[^}]*flex:\s*1[;\s]/s,
    )
    assert.match(empty, /\.empty-pocket\s*\{[^}]*align-content:\s*center/s)
    assert.match(empty, /\.empty-pocket\s*\{[^}]*align-items:\s*center/s)
    assert.doesNotMatch(empty, /\.empty-pocket\s*\{[^}]*align-content:\s*stretch/s)
  })

  it('keeps Make one / Discover at button height', () => {
    const pocket = read('../../components/PocketEmptyState.tsx')
    assert.match(pocket, /host-action-bar empty-pocket-actions/)
    assert.match(empty, /\.empty-pocket-actions\s*\{[^}]*align-self:\s*center/s)
    assert.match(empty, /\.empty-pocket-actions \.btn\s*\{[^}]*height:\s*auto/s)
    assert.doesNotMatch(empty, /\.empty-pocket-actions \.btn\s*\{[^}]*align-self:\s*stretch/s)
    assert.doesNotMatch(empty, /\.empty-pocket-actions \.btn\s*\{[^}]*max-height:/s)
  })

  it('keeps Popal off empty canvases (easter egg only; no showMascot opt-in)', () => {
    const pocket = read('../../components/PocketEmptyState.tsx')
    const library = read('../../views/library/LibraryAppsShelf.tsx')
    const pick = read('../../components/AppPickOverlay.tsx')
    const home = readInUseHomeViewSource()
    assert.doesNotMatch(pocket, /showMascot/)
    assert.doesNotMatch(pocket, /PocketMascot|empty-pocket-hit/)
    assert.doesNotMatch(library, /showMascot/)
    assert.doesNotMatch(pick, /showMascot/)
    assert.doesNotMatch(home, /showMascot/)
  })

  it('lets the remix gallery scroll inside the launcher column', () => {
    assert.match(remix, /\.home-remix\s*\{[^}]*overflow-y:\s*auto/s)
    assert.match(remix, /\.home-remix-grid\s*\{[^}]*minmax\(0, 1fr\) minmax\(0, 1fr\)/s)
    assert.doesNotMatch(remix, /<img|phone-frame|traffic-light/)
  })

  it('lets narrow screens share width without growing height', () => {
    const components = readComponentsCss()
    assert.match(
      components,
      /\.host-action-bar > \.btn,[\s\S]*?flex:\s*1 1 0/,
    )
    assert.match(
      components,
      /\.host-action-bar > \.btn,[\s\S]*?min-height:\s*var\(--touch\)/,
    )
    assert.match(
      empty,
      /@media \(max-width: 374px\)[\s\S]*?\.empty-pocket-actions \.btn\s*\{[^}]*height:\s*auto/s,
    )
  })
})
