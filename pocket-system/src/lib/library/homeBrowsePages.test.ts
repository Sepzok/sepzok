import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildCategoryPageTabs,
  buildCategoryPhysicalPageLabels,
  type CategoryPageGroup,
} from './homeBrowsePages.ts'

function makeCell(id: string) {
  return {
    kind: 'app' as const,
    id,
    app: { id, createdAt: 0 },
  }
}

describe('buildCategoryPageTabs', () => {
  it('maps each non-empty category group to its physical page range', () => {
    const groups: CategoryPageGroup<{ id: string; createdAt: number }>[] = [
      { kind: 'favorite', cells: [makeCell('a1'), makeCell('a2')] },
      { kind: 'category', category: '工具', cells: [makeCell('b1'), makeCell('b2'), makeCell('b3')] },
      { kind: 'category', category: '空分类', cells: [] },
      { kind: 'category', category: '生活', cells: [makeCell('c1')] },
    ]

    const tabs = buildCategoryPageTabs(groups, 2)
    const labels = buildCategoryPhysicalPageLabels(groups, 2)

    assert.deepEqual(tabs, [
      { id: 'favorite', kind: 'favorite', startPage: 0, pageCount: 1 },
      { id: 'category:工具', kind: 'category', name: '工具', startPage: 1, pageCount: 2 },
      { id: 'category:生活', kind: 'category', name: '生活', startPage: 3, pageCount: 1 },
    ])
    assert.equal(labels.length, 4)
    assert.equal(labels[tabs[0].startPage]?.kind, 'favorite')
    assert.equal(labels[tabs[1].startPage]?.name, '工具')
    assert.equal(labels[tabs[2].startPage]?.name, '生活')
  })
})
