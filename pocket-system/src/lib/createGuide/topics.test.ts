import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CREATE_GUIDE_TOPICS,
  getTopicById,
  ideaCategoriesForGuide,
  pickRandomTopic,
  topicsForCategories,
  topicsForCategory,
  topicsForGuide,
} from './topics.ts'

describe('createGuide topics', () => {
  it('gives every visible category at least one topic', () => {
    const cats = ideaCategoriesForGuide()
    assert.ok(cats.every((c) => c.id !== 'custom'))
    assert.ok(cats.some((c) => c.id === 'app:办公'))
    assert.ok(cats.some((c) => c.id === 'app:财经'))
    for (const cat of cats) {
      const topics = topicsForCategory(cat.id, { allowHeavy: true })
      assert.ok(topics.length >= 1, cat.id)
      assert.ok(topics.every((topic) => topic.category === cat.id))
    }
  })

  it('hides heavy 3D topics unless allowHeavy', () => {
    assert.equal(
      topicsForGuide().some((topic) => topic.heavy),
      false,
    )
    assert.ok(topicsForGuide({ allowHeavy: true }).some((topic) => topic.heavy))
    assert.equal(topicsForCategory('creative').some((t) => t.titleZh === '立体'), false)
    assert.ok(
      topicsForCategory('creative', { allowHeavy: true }).some(
        (t) => t.titleZh === '立体',
      ),
    )
  })

  it('hides 方块世界 unless allowVoxel', () => {
    assert.equal(
      topicsForGuide().some((topic) => topic.id === 'voxel-world'),
      false,
    )
    assert.ok(
      topicsForGuide({ allowVoxel: true }).some(
        (topic) => topic.id === 'voxel-world',
      ),
    )
    assert.equal(
      pickRandomTopic({
        topicIds: ['voxel-world'],
        allowVoxel: true,
        random: () => 0,
      })?.id,
      'voxel-world',
    )
    assert.equal(
      pickRandomTopic({
        topicIds: ['voxel-world'],
        random: () => 0,
      }),
      undefined,
    )
  })

  it('picks a random topic without repeating the last id', () => {
    const first = pickRandomTopic({
      category: 'games',
      random: () => 0,
    })
    assert.ok(first)
    const second = pickRandomTopic({
      category: 'games',
      excludeId: first.id,
      random: () => 0,
    })
    assert.ok(second)
    assert.notEqual(second.id, first.id)
    const union = topicsForCategories(['finance', 'life'])
    const fromUnion = pickRandomTopic({
      categories: ['finance', 'life'],
      random: () => 0.999,
    })
    assert.equal(fromUnion?.id, union[union.length - 1]?.id)
    const onlyLedger = pickRandomTopic({
      categories: ['finance', 'life'],
      topicIds: ['ledger'],
      random: () => 0.999,
    })
    const ledger = getTopicById('ledger')
    assert.equal(onlyLedger?.id, ledger?.id)
    assert.equal(getTopicById('board-games')?.category, 'game:棋牌')
    assert.equal(getTopicById('collect')?.category, 'app:资讯')
    assert.equal(
      new Set(CREATE_GUIDE_TOPICS.map((topic) => topic.id)).size,
      CREATE_GUIDE_TOPICS.length,
    )
  })
})
