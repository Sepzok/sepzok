import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CREATE_GUIDE_L1_CATEGORIES } from './directionTaxonomy/guideL1Index.generated.ts'
import {
  createGuideCategoryTitles,
  matchCreateGuideCategoryTitle,
} from './taxonomyBrowse.ts'
import { CREATE_GUIDE_CATEGORIES } from './taxonomyGuideTables.ts'

describe('taxonomyBrowse', () => {
  it('L1 index matches full guide tables (single generator source)', () => {
    assert.equal(
      CREATE_GUIDE_L1_CATEGORIES.length,
      CREATE_GUIDE_CATEGORIES.length,
    )
    for (let i = 0; i < CREATE_GUIDE_CATEGORIES.length; i++) {
      const lite = CREATE_GUIDE_L1_CATEGORIES[i]
      const full = CREATE_GUIDE_CATEGORIES[i]
      assert.equal(lite.id, full.id)
      assert.equal(lite.titleZh, full.titleZh)
      assert.equal(lite.titleEn, full.titleEn)
      assert.equal(lite.tree, full.tree)
    }
  })

  it('createGuideCategoryTitles uses L1 index only', () => {
    const zh = createGuideCategoryTitles('zh-CN')
    assert.ok(zh.includes('工具'))
    assert.ok(zh.includes('动作'))
    assert.equal(zh.length, CREATE_GUIDE_L1_CATEGORIES.length)
  })

  it('matchCreateGuideCategoryTitle maps legacy and ids', () => {
    assert.equal(matchCreateGuideCategoryTitle('tools', 'zh-CN'), '工具')
    assert.equal(matchCreateGuideCategoryTitle('app:工具', 'zh-CN'), '工具')
    assert.equal(matchCreateGuideCategoryTitle('自定义类目', 'zh-CN'), null)
  })
})