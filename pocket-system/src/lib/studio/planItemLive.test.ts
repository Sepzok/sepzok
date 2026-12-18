import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { CreatePlan } from './createPlanTypes.ts'
import {
  planChapterLineIsActive,
  planItemIsWorkActive,
  planItemLiveBarText,
  planItemLiveDisplayText,
  planItemPulseIndex,
  planItemWorkActiveLabels,
  planItemWorkFocus,
} from './planItemLive.ts'

function plan(
  items: CreatePlan['items'],
  groups?: CreatePlan['groups'],
): CreatePlan {
  return {
    goal: '做应用',
    items,
    groups,
    revision: 1,
    updatedAt: 1,
  }
}

describe('planItemLive', () => {
  it('pulses doing while busy', () => {
    const withDoing = plan([
      { id: 'a', label: '甲', status: 'done' },
      { id: 'b', label: '乙', status: 'doing' },
      { id: 'c', label: '丙', status: 'todo' },
    ])
    assert.deepEqual(planItemWorkFocus(withDoing, true), {
      activeIds: ['b'],
    })
    assert.deepEqual(planItemWorkFocus(withDoing, false), { activeIds: [] })
  })

  it('falls back to every open item in the first open chapter, not only the first todo', () => {
    const grouped = plan(
      [
        { id: 'a', label: '甲', status: 'todo' },
        { id: 'b', label: '乙', status: 'todo' },
        { id: 'c', label: '丙', status: 'todo' },
        { id: 'd', label: '丁', status: 'todo' },
      ],
      [
        {
          id: 'g1',
          kind: 'region',
          title: '记一笔',
          items: [
            { id: 'a', label: '甲', status: 'todo' },
            { id: 'b', label: '乙', status: 'todo' },
          ],
        },
        {
          id: 'g2',
          kind: 'region',
          title: '明细',
          items: [
            { id: 'c', label: '丙', status: 'todo' },
            { id: 'd', label: '丁', status: 'todo' },
          ],
        },
      ],
    )
    assert.deepEqual(planItemWorkFocus(grouped, true), {
      activeIds: ['a', 'b'],
    })
    assert.equal(planItemIsWorkActive('b', ['a', 'b']), true)
    assert.equal(planItemIsWorkActive('c', ['a', 'b']), false)
    assert.equal(planItemPulseIndex('b', ['a', 'b']), 1)
    assert.equal(planItemPulseIndex('c', ['a', 'b']), -1)
  })

  it('skips a fully done first chapter and uses the next open chapter', () => {
    const grouped = plan(
      [
        { id: 'a', label: '甲', status: 'done' },
        { id: 'b', label: '乙', status: 'done' },
        { id: 'c', label: '丙', status: 'todo' },
        { id: 'd', label: '丁', status: 'todo' },
      ],
      [
        {
          id: 'g1',
          kind: 'region',
          title: '记一笔',
          items: [
            { id: 'a', label: '甲', status: 'done' },
            { id: 'b', label: '乙', status: 'done' },
          ],
        },
        {
          id: 'g2',
          kind: 'region',
          title: '明细',
          items: [
            { id: 'c', label: '丙', status: 'todo' },
            { id: 'd', label: '丁', status: 'todo' },
          ],
        },
      ],
    )
    assert.deepEqual(planItemWorkFocus(grouped, true), {
      activeIds: ['c', 'd'],
    })
  })

  it('flat plans treat all open todos as the first chapter', () => {
    const onlyTodo = plan([
      { id: 'a', label: '甲', status: 'done' },
      { id: 'c', label: '丙', status: 'todo' },
      { id: 'e', label: '戊', status: 'todo' },
    ])
    assert.deepEqual(planItemWorkFocus(onlyTodo, true), {
      activeIds: ['c', 'e'],
    })
    assert.deepEqual(planItemWorkFocus(null, true), { activeIds: [] })
  })

  it('filters wait copy for live display', () => {
    assert.equal(planItemLiveDisplayText('推理中…', 'thinking', '想一想'), '')
    assert.equal(planItemLiveDisplayText('想一想', '', '想一想'), '')
    assert.equal(
      planItemLiveDisplayText('正在写 index.html\n下一行', 'text', '想一想'),
      '下一行',
    )
  })

  it('keeps sticky progress or wait hint on the plan live bar', () => {
    assert.equal(
      planItemLiveBarText('正在写 index.html', 'text', '想一想', ''),
      '正在写 index.html',
    )
    assert.equal(
      planItemLiveBarText('推理中…', 'thinking', '想一想', '正在写 index.html'),
      '正在写 index.html',
    )
    assert.equal(planItemLiveBarText('想一想', '', '想一想', '上一句'), '上一句')
    assert.equal(planItemLiveBarText('', 'thinking', '想一想', ''), '想一想')
    assert.equal(planItemLiveBarText('', '', '', ''), '')
  })

  it('matches chapter lines against the active label set', () => {
    assert.equal(planChapterLineIsActive('记一笔', ['记一笔', '明细']), true)
    assert.equal(planChapterLineIsActive(' 明细 ', ['记一笔', '明细']), true)
    assert.equal(planChapterLineIsActive('别的', ['记一笔']), false)
    assert.equal(planChapterLineIsActive('记一笔', null), false)
    const labels = planItemWorkActiveLabels(
      plan([
        { id: 'a', label: '甲', status: 'todo' },
        { id: 'b', label: '乙', status: 'todo' },
      ]),
      { activeIds: ['a', 'b'] },
    )
    assert.deepEqual(labels, ['甲', '乙'])
  })
})