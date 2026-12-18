import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import {
  addFavoriteAppId,
  hydrateFavoriteAppIds,
  isFavoriteAppId,
  listFavoriteAppIds,
  removeFavoriteAppId,
  toggleFavoriteAppId,
} from './favoriteApps.ts'
import {
  loadHomeBrowseMode,
  saveHomeBrowseMode,
} from './homeBrowseMode.ts'
import {
  buildCategoryPageGroups,
  buildCategoryPhysicalPageLabels,
  buildChronoPhysicalPageLabels,
  categoryGroupCells,
  formatHomePhysicalPageLabel,
  physicalPagesFromGroups,
} from './homeBrowsePages.ts'
import { sortAppsOldestFirst } from './appScreenPager.ts'
import { CREATE_GUIDE_CATEGORIES } from '../createGuide/taxonomy.ts'

const here = dirname(fileURLToPath(import.meta.url))
const originalLocalStorage = globalThis.localStorage

function mockLocalStorage() {
  const store = new Map<string, string>()
  const api = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
    key() {
      return null
    },
    get length() {
      return store.size
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: api,
  })
}

beforeEach(() => {
  mockLocalStorage()
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('favoriteApps', () => {
  it('adds, toggles, and removes favorites', () => {
    hydrateFavoriteAppIds([])
    addFavoriteAppId('a')
    addFavoriteAppId('a')
    assert.deepEqual(listFavoriteAppIds(), ['a'])
    assert.equal(isFavoriteAppId('a'), true)
    assert.equal(toggleFavoriteAppId('a'), false)
    assert.equal(isFavoriteAppId('a'), false)
    assert.equal(toggleFavoriteAppId('b'), true)
    removeFavoriteAppId('b')
    assert.deepEqual(listFavoriteAppIds(), [])
  })

  it('caches listFavoriteAppIds for useSyncExternalStore getSnapshot', () => {
    hydrateFavoriteAppIds([])
    const emptyA = listFavoriteAppIds()
    const emptyB = listFavoriteAppIds()
    assert.equal(Object.is(emptyA, emptyB), true)
    addFavoriteAppId('snap-a')
    const withA = listFavoriteAppIds()
    assert.equal(Object.is(withA, emptyA), false)
    assert.equal(Object.is(withA, listFavoriteAppIds()), true)
    addFavoriteAppId('snap-a')
    assert.equal(Object.is(withA, listFavoriteAppIds()), true)
    hydrateFavoriteAppIds([])
    const emptyAgain = listFavoriteAppIds()
    assert.deepEqual(emptyAgain, [])
    assert.equal(Object.is(emptyAgain, listFavoriteAppIds()), true)
  })
})

describe('homeBrowseMode', () => {
  it('defaults to chrono and persists category', () => {
    saveHomeBrowseMode('chrono')
    assert.equal(loadHomeBrowseMode(), 'chrono')
    saveHomeBrowseMode('category')
    assert.equal(loadHomeBrowseMode(), 'category')
    saveHomeBrowseMode('chrono')
  })
})

describe('homeBrowsePages', () => {
  it('chrono browse keeps oldest first so newest apps append at the end', () => {
    const sorted = sortAppsOldestFirst([
      { id: 'new', createdAt: 50 },
      { id: 'old', createdAt: 10 },
      { id: 'mid', createdAt: 30 },
    ])
    assert.deepEqual(
      sorted.map((row) => row.id),
      ['old', 'mid', 'new'],
    )
    const homeView = readInUseHomeViewSource()
    assert.match(homeView, /sort:\s*sortAppsOldestFirst/)
    assert.doesNotMatch(homeView, /sortAppsByLastOpened/)
  })

  it('builds favorite then category groups and splits overflow pages', () => {
    const apps = [
      { id: 'f1', name: 'Fav', category: '工作', createdAt: 1 },
      { id: 'w1', name: 'Work1', category: '工作', createdAt: 2 },
      { id: 'w2', name: 'Work2', category: '工作', createdAt: 3 },
      { id: 'p1', name: 'Play', category: '娱乐', createdAt: 4 },
    ]
    const groups = buildCategoryPageGroups({
      apps,
      favoriteIds: ['f1'],
      iconOrder: [],
      includeDraft: false,
    })
    assert.equal(groups.length, 3)
    assert.equal(groups[0]?.kind, 'favorite')
    assert.deepEqual(
      groups[0]?.cells.map((cell) => cell.id),
      ['f1'],
    )
    assert.equal(groups[1]?.kind, 'category')
    assert.equal(groups[1]?.category, '娱乐')
    assert.equal(groups[2]?.kind, 'category')
    assert.equal(groups[2]?.category, '工作')
    const pages = physicalPagesFromGroups(categoryGroupCells(groups), 2)
    assert.ok(pages.length >= 3)
    assert.ok(pages.every((page) => page.length <= 2))
  })

  it('orders create-page L1 buckets before user-made names', () => {
    const toolsIdx = CREATE_GUIDE_CATEGORIES.findIndex((c) => c.titleZh === '工具')
    const lifeIdx = CREATE_GUIDE_CATEGORIES.findIndex((c) => c.titleZh === '生活')
    assert.ok(toolsIdx >= 0 && lifeIdx > toolsIdx)
    const groups = buildCategoryPageGroups({
      apps: [
        { id: 'w', name: 'Work', category: '工作', createdAt: 1 },
        { id: 'l', name: 'Life', category: 'life', createdAt: 2 },
        { id: 't', name: 'Tool', category: 'tools', createdAt: 3 },
      ],
      favoriteIds: [],
      iconOrder: [],
      includeDraft: false,
      locale: 'zh-CN',
    })
    assert.deepEqual(
      groups.map((g) => g.category),
      ['工具', '生活', '工作'],
    )
  })

  it('labels physical pages as favorite/category index and chrono n/total', () => {
    const apps = [
      { id: 'f1', name: 'Fav', category: '工作', createdAt: 1 },
      { id: 'w1', name: 'Work1', category: '工作', createdAt: 2 },
      { id: 'w2', name: 'Work2', category: '工作', createdAt: 3 },
      { id: 'w3', name: 'Work3', category: '工作', createdAt: 4 },
      { id: 'p1', name: 'Play', category: '娱乐', createdAt: 5 },
    ]
    const groups = buildCategoryPageGroups({
      apps,
      favoriteIds: ['f1'],
      iconOrder: [],
      includeDraft: false,
    })
    const labels = buildCategoryPhysicalPageLabels(groups, 2)
    const copy = {
      favorite: '收藏',
      category: (name: string, n: number) => `${name}/${n}`,
      chrono: (n: number, total: number) => `${n}/${total}`,
    }
    assert.deepEqual(
      labels.map((row) => formatHomePhysicalPageLabel(row, copy)),
      ['收藏/1', '娱乐/1', '工作/1', '工作/2'],
    )
    assert.deepEqual(
      buildChronoPhysicalPageLabels(3).map((row) =>
        formatHomePhysicalPageLabel(row, copy),
      ),
      ['1/3', '2/3', '3/3'],
    )
  })
})
