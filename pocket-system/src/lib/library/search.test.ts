import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { AppScreenCell } from './appScreenPager.ts'
import {
  appMatchesLibrarySearch,
  filterAppScreenCellsBySearch,
  filterAppsByLibrarySearch,
  normalizeLibrarySearchQuery,
  type LibrarySearchableApp,
} from './search.ts'

describe('library search', () => {
  it('normalizes whitespace and case', () => {
    assert.equal(normalizeLibrarySearchQuery('  Foo   BAR '), 'foo bar')
    assert.equal(normalizeLibrarySearchQuery('   '), '')
  })

  it('empty query matches everything', () => {
    assert.equal(appMatchesLibrarySearch({ name: '记账' }, ''), true)
    assert.equal(appMatchesLibrarySearch({ name: '记账' }, '   '), true)
  })

  it('matches name, description, or category', () => {
    const app = {
      name: '随造记账',
      description: '记下今天花了什么',
      category: '工具',
    }
    assert.equal(appMatchesLibrarySearch(app, '记账'), true)
    assert.equal(appMatchesLibrarySearch(app, '花了'), true)
    assert.equal(appMatchesLibrarySearch(app, '工具'), true)
    assert.equal(appMatchesLibrarySearch(app, '天气'), false)
  })

  it('requires every token to match', () => {
    const app = { name: '随造记账', category: '工具' }
    assert.equal(appMatchesLibrarySearch(app, '随造 工具'), true)
    assert.equal(appMatchesLibrarySearch(app, '随造 天气'), false)
  })

  it('filters a list', () => {
    const apps = [
      { id: '1', name: '天气' },
      { id: '2', name: '记账本' },
    ]
    assert.deepEqual(filterAppsByLibrarySearch(apps, '记'), [
      { id: '2', name: '记账本' },
    ])
    assert.deepEqual(filterAppsByLibrarySearch(apps, ''), apps)
  })

  it('filters home screen cells including drafts', () => {
    const cells: readonly AppScreenCell<LibrarySearchableApp>[] = [
      { kind: 'app', id: '1', app: { name: '天气', description: '看外面' } },
      { kind: 'app', id: '2', app: { name: '记账本', category: '工具' } },
      { kind: 'draft', id: 'draft', draft: { id: 'd1', name: '未完成的天气' } },
    ]
    assert.deepEqual(
      filterAppScreenCellsBySearch(cells, '').map((cell) => cell.id),
      ['1', '2', 'draft'],
    )
    assert.deepEqual(
      filterAppScreenCellsBySearch(cells, '天气').map((cell) => cell.id),
      ['1', 'draft'],
    )
    assert.deepEqual(
      filterAppScreenCellsBySearch(cells, '工具').map((cell) => cell.id),
      ['2'],
    )
    assert.deepEqual(filterAppScreenCellsBySearch(cells, '没有这个'), [])
  })
})
