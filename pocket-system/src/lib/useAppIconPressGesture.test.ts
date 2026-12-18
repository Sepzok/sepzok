import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  resolveAppLauncherGesture,
  shouldSwallowTapAfterPress,
} from './appLauncherGesture.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('useAppIconPressGesture', () => {
  it('wraps useLongPress and swallows tap after long-press via consume', () => {
    const src = read('./useAppIconPressGesture.ts')
    assert.match(src, /useLongPress/)
    assert.match(src, /longPress\.consume\(\)/)
    assert.match(src, /tryHostTapHaptic/)
    const cell = read('../components/LibraryAppsIconCell.tsx')
    assert.match(cell, /useAppIconPressGesture/)
    assert.match(cell, /onClick=\{press\.onClick\}/)
    assert.doesNotMatch(cell, /longPress\.consume/)
  })

  it('locks tap after long-press via shared contract helpers', () => {
    assert.equal(
      resolveAppLauncherGesture({ kind: 'long-press', selectMode: false }),
      'menu',
    )
    assert.equal(shouldSwallowTapAfterPress({ fired: true, cancelled: false }), true)
    assert.equal(shouldSwallowTapAfterPress({ fired: false, cancelled: false }), false)
  })

  it('search result rows reuse the same press hook', () => {
    const search = read('../components/LibraryAppsSearch.tsx')
    assert.match(search, /useAppIconPressGesture/)
    assert.match(search, /library-apps-search-cancel/)
    assert.match(search, /library-apps-search-results/)
  })
})