import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ArchivedSelectionBar } from './ArchivedSelectionBar'

const here = dirname(fileURLToPath(import.meta.url))
const read = (path: string) => readFileSync(join(here, path), 'utf8')

describe('archived multi select', () => {
  it('renders count and disables archive actions with no selection', () => {
    const render = (ids: string[]) => renderToStaticMarkup(createElement(ArchivedSelectionBar, {
      selectedIds: new Set(ids), onRestore: () => {}, onPurge: () => {},
    }))
    const empty = render([])
    assert.match(empty, /role="status">0 selected</)
    assert.equal((empty.match(/disabled=""/g) ?? []).length, 2)
    const selected = render(['one', 'two'])
    assert.match(selected, /role="status">2 selected</)
    assert.doesNotMatch(selected, /disabled=""/)
  })

  it('hides open actions for rows while selection is active', () => {
    const shelf = read('./LibraryAppsShelf.tsx')
    assert.match(shelf, /!selectMode \?\s*\([\s\S]*?library\.apps\.open[\s\S]*?\)\s*:\s*null/)
    assert.match(shelf, /showArchived && !showingDetail && !chatsSurface && !onDeleteChat && selectMode/)
    assert.match(shelf, /<ArchivedSelectionBar selectedIds=\{selectedIds\}/)
  })

  it('exits selection and clears selected ids when home leaves archive', () => {
    const home = read('../home/HomeManageSession.tsx')
    assert.match(home, /const clearSelection = \(\) => setSelectedIds\(new Set\(\)\)[\s\S]{0,100}const exitSelectMode = \(\) => \{[\s\S]{0,120}clearSelection\(\)/)
    assert.match(home, /if \(showArchived\) exitSelectMode\(\)\s*setShowArchived\(false\)\s*setCategoryFilter\(next\)/)
  })
})
