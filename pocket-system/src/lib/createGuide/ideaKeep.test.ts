import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  dropKeptIdea,
  IDEA_KEEP_CAP,
  keepIdeaSpot,
  keptIdeaCardText,
  keptIdeaDraftPatch,
  parseKeptIdeas,
} from './ideaKeep.ts'

describe('ideaKeep', () => {
  it('keeps newest first, dedupes by title, and caps the list', () => {
    const first = keepIdeaSpot([], {
      id: 'a',
      title: '记花销',
      body: '记下每一笔。',
      mix: '记账+随手',
      kit: { capabilityIds: [], invokeActionKeys: [] },
    }, 10)
    const second = keepIdeaSpot(first, {
      id: 'b',
      title: '夜跑条',
      body: '记下今晚跑了没。',
      mix: '夜跑+打卡',
      kit: { capabilityIds: ['speech'], invokeActionKeys: [] },
    }, 20)
    assert.equal(second[0]?.title, '夜跑条')
    assert.equal(second[1]?.title, '记花销')
    const again = keepIdeaSpot(second, {
      id: 'c',
      title: '记花销',
      body: '新做法。',
      mix: '记账',
      kit: { capabilityIds: [], invokeActionKeys: [] },
    }, 30)
    assert.equal(again.length, 2)
    assert.equal(again[0]?.body, '新做法。')
    assert.equal(dropKeptIdea(again, 'c').length, 1)
    let list = again
    for (let i = 0; i < IDEA_KEEP_CAP + 4; i += 1) {
      list = keepIdeaSpot(list, {
        title: `点子${i}`,
        body: '做法。',
        mix: '词',
        kit: { capabilityIds: [], invokeActionKeys: [] },
      }, 100 + i)
    }
    assert.equal(list.length, IDEA_KEEP_CAP)
    assert.equal(list[0]?.title, `点子${IDEA_KEEP_CAP + 3}`)
  })

  it('parses stored items and formats title plus body', () => {
    const parsed = parseKeptIdeas(
      JSON.stringify({
        items: [
          {
            id: 'k1',
            title: '记花销',
            body: '记下每一笔。',
            mix: '记账+随手',
            kit: { capabilityIds: ['camera'] },
            savedAt: 1,
          },
          { title: '', body: '坏的' },
        ],
      }),
    )
    assert.equal(parsed.length, 1)
    assert.equal(keptIdeaCardText(parsed[0]!), '记花销\n记下每一笔。')
    assert.deepEqual(keptIdeaDraftPatch(parsed[0]!), {
      capabilityIds: ['camera'],
      invokeActionKeys: [],
      sparkPicks: ['记账+随手'],
      sparkFormBias: undefined,
      sparkIdeaStyle: undefined,
    })
    assert.deepEqual(parseKeptIdeas('not-json'), [])
  })
})
