import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  discoverOfficialIdFromHistory,
  discoverPaneFromHistory,
  isDiscoverPane,
} from './discoverNav.ts'

const here = path.dirname(fileURLToPath(import.meta.url))

describe('discoverNav', () => {
  it('accepts only Discover menu / builtin / nearby', () => {
    assert.equal(isDiscoverPane('menu'), true)
    assert.equal(isDiscoverPane('builtin'), true)
    assert.equal(isDiscoverPane('nearby'), true)
    assert.equal(isDiscoverPane('store-sync'), false)
    assert.equal(isDiscoverPane('online'), false)
    assert.equal(isDiscoverPane('apps'), false)
    assert.equal(isDiscoverPane(''), false)
  })

  it('reads pane from discover history and defaults to menu', () => {
    assert.equal(
      discoverPaneFromHistory({ view: 'discover', discoverPane: 'builtin' }),
      'builtin',
    )
    assert.equal(discoverPaneFromHistory({ view: 'discover' }), 'menu')
    assert.equal(
      discoverPaneFromHistory({ view: 'settings', discoverPane: 'builtin' }),
      'menu',
    )
    assert.equal(discoverPaneFromHistory(null), 'menu')
    assert.equal(
      discoverOfficialIdFromHistory({
        view: 'discover',
        discoverOfficialId: 'demo-remind',
      }),
      'demo-remind',
    )
    assert.equal(
      discoverOfficialIdFromHistory({ view: 'discover', discoverOfficialId: '' }),
      null,
    )
    assert.equal(
      discoverOfficialIdFromHistory({
        view: 'library',
        discoverOfficialId: 'demo-remind',
      }),
      null,
    )
  })

  it('DiscoverView pushes nested panes so back returns to Discover menu', () => {
    const src = readFileSync(
      path.join(here, '../views/DiscoverView.tsx'),
      'utf8',
    )
    assert.match(src, /pushPocketView\('discover'/)
    assert.match(src, /discoverPane/)
    assert.match(src, /bindPopstate/)
    assert.match(src, /__sepzokDiscoverBack/)
    assert.match(src, /LibraryAppsSearchToggle/)
    assert.match(src, /query=\{searchQuery\}/)
    assert.match(src, /discoverOfficialId/)
    assert.match(src, /openOfficialDetail/)
    assert.match(src, /closeOfficialDetail/)
    assert.match(src, /officialIdRef\.current/)
    assert.match(src, /leaveHostLauncherToHome/)
    assert.match(
      src,
      /next === 'builtin' && !isOfficialBuiltinShelfEnabled\(\)/,
    )
    assert.doesNotMatch(src, /store-sync/)
    assert.doesNotMatch(src, /NearbyStoreSyncPanel/)
    assert.doesNotMatch(src, /discover-run-store/)
    assert.doesNotMatch(src, /if \(from === 'menu'\) return false/)
  })
})

