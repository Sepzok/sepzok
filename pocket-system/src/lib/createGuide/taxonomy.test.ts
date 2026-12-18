import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CREATE_GUIDE_EXAMPLES } from './catalog.ts'
import {
  CREATE_GUIDE_CATEGORIES,
  CREATE_GUIDE_TOPICS,
  CUSTOM_STORE_ID,
  DOMAIN_CHIP_ORDER,
  LEGACY_DOMAIN_ALIAS,
  canonicalDomainId,
  defaultFormForDomain,
  getTopicById,
  isCustomStoreId,
  libraryCategoryFromCreateLabel,
  matchCreateGuideCategoryTitle,
  topicsForCategory,
  topicsForCategories,
} from './taxonomy.ts'

describe('create taxonomy', () => {
  it('builds picker L1 from the direction catalog, not the old eleven chips', () => {
    const ids = CREATE_GUIDE_CATEGORIES.map((c) => c.id)
    assert.ok(ids.includes('app:工具'))
    assert.ok(ids.includes('app:安全'))
    assert.ok(ids.includes('game:动作'))
    assert.ok(ids.includes('game:恋爱养成'))
    assert.ok(!ids.includes('custom'))
    assert.ok(!ids.includes('games'))
    assert.ok(!CREATE_GUIDE_CATEGORIES.some((c) => c.heavy))
    assert.ok(CREATE_GUIDE_CATEGORIES.every((c) => c.tree === 'app' || c.tree === 'game'))
    assert.ok(!DOMAIN_CHIP_ORDER.includes('office'))
    assert.ok(!DOMAIN_CHIP_ORDER.includes('finance'))
    assert.ok(!DOMAIN_CHIP_ORDER.includes('social'))
    assert.ok(!DOMAIN_CHIP_ORDER.includes('entertainment'))
  })

  it('keeps second-level titles off official example names', () => {
    const exampleTitles = new Set(CREATE_GUIDE_EXAMPLES.map((ex) => ex.titleZh))
    for (const topic of CREATE_GUIDE_TOPICS) {
      if (topic.voxel) continue
      assert.ok(!exampleTitles.has(topic.titleZh), topic.titleZh)
    }
    assert.ok(!CREATE_GUIDE_TOPICS.some((t) => t.titleZh === '记账理财'))
    assert.ok(!CREATE_GUIDE_TOPICS.some((t) => t.titleZh === '手帐日记'))
    assert.ok(!CREATE_GUIDE_TOPICS.some((t) => t.titleZh === '2D 角色'))
    assert.ok(!CREATE_GUIDE_TOPICS.some((t) => t.titleZh === '记账'))
    const collect = getTopicById('collect')
    assert.equal(collect?.category, 'app:资讯')
    assert.equal(collect?.titleZh, '收藏')
    assert.equal(getTopicById('workout')?.category, 'app:健康')
    assert.equal(getTopicById('board-games')?.category, 'game:棋牌')
    assert.equal(topicsForCategory('health').some((t) => t.titleZh === '收藏'), false)
  })

  it('gives enough second-level topics per first-level', () => {
    for (const cat of CREATE_GUIDE_CATEGORIES) {
      const topics = topicsForCategory(cat.id, { allowHeavy: true })
      if (cat.id === 'app:安全') {
        assert.deepEqual(
          topics.map((topic) => topic.titleZh),
          ['防护'],
        )
        continue
      }
      assert.ok(topics.length >= 3, `${cat.id} ${topics.length}`)
    }
  })

  it('gates only 3D topics', () => {
    assert.equal(topicsForCategory('creative').some((t) => t.titleZh === '绘画'), true)
    assert.equal(topicsForCategory('creative').some((t) => t.titleZh === '立体'), false)
    assert.ok(
      topicsForCategory('creative', { allowHeavy: true }).some((t) => t.titleZh === '立体'),
    )
    assert.equal(getTopicById('scene-3d')?.titleZh, undefined)
    assert.equal(getTopicById('scene-3d', { allowHeavy: true })?.titleZh, '立体')
  })

  it('hides 方块世界 unless the host module is on', () => {
    assert.equal(
      topicsForCategory('games').some((t) => t.id === 'voxel-world'),
      false,
    )
    assert.ok(
      topicsForCategory('games', { allowVoxel: true }).some(
        (t) => t.id === 'voxel-world',
      ),
    )
    const topic = getTopicById('voxel-world', { allowVoxel: true })
    assert.equal(topic?.category, 'game:生存建造')
    assert.equal(topic?.titleZh, '方块世界')
    assert.equal(getTopicById('voxel-world'), undefined)
  })

  it('aliases leftover cloud domains without showing old ids', () => {
    assert.equal(canonicalDomainId('boardGames'), 'games')
    assert.equal(canonicalDomainId('healthNews'), 'app:健康')
    assert.equal(canonicalDomainId('journalLife'), 'app:生活')
    assert.equal(canonicalDomainId('productivity'), 'app:工具')
    assert.equal(canonicalDomainId('parentLearn'), 'app:学习')
    assert.equal(canonicalDomainId('heavy3d'), 'app:创意')
    assert.equal(canonicalDomainId('heavy2d'), 'app:创意')
    assert.equal(canonicalDomainId('tools'), 'app:工具')
    assert.ok(!Object.values(LEGACY_DOMAIN_ALIAS).includes('healthNews' as never))
  })

  it('unions topics from selected categories', () => {
    const finance = topicsForCategory('finance')
    const life = topicsForCategory('life')
    const union = topicsForCategories(['finance', 'life'])
    assert.ok(finance.length > 0)
    assert.ok(life.length > 0)
    assert.equal(union.length, finance.length + life.length)
    for (const topic of finance) {
      assert.ok(union.some((row) => row.id === topic.id), topic.id)
    }
    for (const topic of life) {
      assert.ok(union.some((row) => row.id === topic.id), topic.id)
    }
    assert.equal(
      union.some((row) => row.category === 'health'),
      false,
    )
  })

  it('pre-fills form from domain', () => {
    assert.equal(defaultFormForDomain('games'), 'game')
    assert.equal(defaultFormForDomain('tools'), 'app')
    assert.equal(defaultFormForDomain('custom'), 'app')
    assert.equal(defaultFormForDomain(null), 'app')
  })

  it('keeps topic ids unique and custom out of the static table', () => {
    assert.equal(
      new Set(CREATE_GUIDE_TOPICS.map((t) => t.id)).size,
      CREATE_GUIDE_TOPICS.length,
    )
    assert.equal(isCustomStoreId(CUSTOM_STORE_ID), true)
    assert.equal(isCustomStoreId('tools'), false)
  })

  it('maps create-page ids and leftover aliases to L1 titles; custom names stay raw', () => {
    assert.equal(matchCreateGuideCategoryTitle('tools', 'zh-CN'), '工具')
    assert.equal(matchCreateGuideCategoryTitle('app:生活', 'zh-CN'), '生活')
    assert.equal(matchCreateGuideCategoryTitle('Tools', 'zh-CN'), '工具')
    assert.equal(matchCreateGuideCategoryTitle('工作', 'zh-CN'), null)
    assert.equal(libraryCategoryFromCreateLabel('life'), '生活')
    assert.equal(libraryCategoryFromCreateLabel(' 花店 '), '花店')
  })
})
