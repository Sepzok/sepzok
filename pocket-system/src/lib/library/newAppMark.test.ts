import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { isNewLightApp } from './newAppMark.ts'

const read = (rel: string) =>
  readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8')

describe('isNewLightApp', () => {
  it('treats missing or zero openCount as new', () => {
    assert.equal(isNewLightApp({}), true)
    assert.equal(isNewLightApp({ openCount: 0 }), true)
    assert.equal(isNewLightApp({ openCount: undefined }), true)
  })

  it('treats openCount >= 1 as not new', () => {
    assert.equal(isNewLightApp({ openCount: 1 }), false)
    assert.equal(isNewLightApp({ openCount: 42 }), false)
  })

  it('never marks archived apps as new', () => {
    assert.equal(isNewLightApp({ openCount: 0, archivedAt: 1 }), false)
    assert.equal(isNewLightApp({ archivedAt: Date.now() }), false)
  })

  it('skips home-skin apps', () => {
    assert.equal(isNewLightApp({ openCount: 0, role: 'home' }), false)
    assert.equal(isNewLightApp({ openCount: 0, presetId: 'home-classic' }), false)
  })
})

describe('LibraryAppsIconCell new mark guard', () => {
  const cell = read('components/LibraryAppsIconCell.tsx')
  const row = read('views/library/AppListRow.tsx')
  const mark = read('components/AppNewDot.tsx')
  const css = read('styles/library/library-apps-icons.css')

  it('renders the text badge only through isNewLightApp', () => {
    assert.match(cell, /isNewLightApp\(/)
    assert.match(cell, /<AppNewDot\s+label=\{newAppBadge\}\s*\/>/)
    assert.match(row, /<AppNewDot\s+label=\{t\('library\.apps\.newAppBadge'\)\}\s*\/>/)
    assert.match(mark, /app-new-badge/)
    assert.match(mark, /\{label\}/)
    assert.doesNotMatch(mark, /app-new-dot/)
    assert.match(css, /\.app-new-badge\s*\{/)
    assert.doesNotMatch(css, /\.app-new-dot\s*\{/)
    assert.doesNotMatch(cell, /openCount\s*\?\?\s*0/)
    assert.doesNotMatch(cell, /openCount\s*===\s*0/)
  })
})

describe('openRun clears new mark via catalog', () => {
  const openRun = read('app/useAppOpenRun.ts')

  it('awaits disk+catalog open before navigate; no fire-and-forget recordAppOpen', () => {
    assert.match(openRun, /import \{ recordAppOpenInCatalog \} from '\.\.\/lib\/libraryOrg'/)
    assert.match(openRun, /await recordAppOpenInCatalog\(setApps,\s*app\)/)
    assert.doesNotMatch(openRun, /\brecordAppOpen\b(?!InCatalog)/)
    assert.doesNotMatch(openRun, /void recordAppOpenInCatalog/)
  })
})