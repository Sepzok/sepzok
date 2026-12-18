import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createPlanQuoteMatches,
  createPlanQuotesEqual,
  formatCreatePlanQuoteChip,
  formatCreatePlanQuoteUserText,
  parseCreatePlanQuotePayload,
  serializeCreatePlanQuotePayload,
  toggleCreatePlanQuote,
  writeCreatePlanQuoteRef,
} from './createPlanQuote.ts'

const first = {
  source: 'plan' as const,
  label: '输入时长数字',
  target: {
    kind: 'item' as const,
    groupId: 'convert',
    itemId: 'i1',
    index: 1,
    groupTitle: '换算页',
  },
}

const second = {
  source: 'plan' as const,
  label: '输入时长数字',
  target: {
    kind: 'item' as const,
    groupId: 'convert',
    itemId: 'i2',
    index: 2,
    groupTitle: '换算页',
  },
}

describe('create plan quote', () => {
  it('toggles the same row off and formats spec vs plan text', () => {
    const spec = { source: 'spec' as const, label: '加一笔' }
    const plan = { source: 'plan' as const, label: '加一笔' }
    assert.equal(createPlanQuotesEqual(spec, spec), true)
    assert.equal(createPlanQuotesEqual(spec, plan), false)
    assert.deepEqual(toggleCreatePlanQuote(null, spec), spec)
    assert.equal(toggleCreatePlanQuote(spec, spec), null)
    assert.equal(formatCreatePlanQuoteChip(spec), '蓝图 · 加一笔')
    assert.equal(formatCreatePlanQuoteChip(spec, 'en'), 'Blueprint · 加一笔')
    assert.equal(formatCreatePlanQuoteChip(plan), '加一笔')
    assert.equal(
      formatCreatePlanQuoteUserText(spec, '放到顶部'),
      '蓝图：加一笔\n放到顶部',
    )
    assert.equal(
      formatCreatePlanQuoteUserText(plan, '改成按月', 'en'),
      'Plan: 加一笔\n改成按月',
    )
  })

  it('locates duplicate labels by item id, not the first matching text', () => {
    assert.equal(createPlanQuotesEqual(first, second), false)
    assert.equal(toggleCreatePlanQuote(first, second), second)
    assert.equal(
      createPlanQuoteMatches(second, 'plan', {
        kind: 'item',
        groupId: 'convert',
        itemId: 'i2',
        index: 2,
        groupTitle: '换算页',
      }),
      true,
    )
    assert.equal(
      createPlanQuoteMatches(second, 'plan', {
        kind: 'item',
        groupId: 'convert',
        itemId: 'i1',
        index: 1,
        groupTitle: '换算页',
      }),
      false,
    )
    assert.equal(
      createPlanQuoteMatches({ source: 'plan', label: '输入时长数字' }, 'plan', {
        kind: 'item',
        groupId: 'convert',
        itemId: 'i1',
        index: 1,
        groupTitle: '换算页',
      }),
      false,
    )
    const secondText = formatCreatePlanQuoteUserText(second, '改成选单位')
    const firstText = formatCreatePlanQuoteUserText(first, '改成选单位')
    assert.match(secondText, /id:i2/)
    assert.match(secondText, /第2条/)
    assert.doesNotMatch(secondText, /^计划：输入时长数字\n/)
    assert.match(firstText, /id:i1/)
    assert.notEqual(firstText, secondText)
    assert.equal(
      formatCreatePlanQuoteChip(second),
      '第2条 · 输入时长数字',
    )
    const roundTrip = parseCreatePlanQuotePayload(
      'plan',
      serializeCreatePlanQuotePayload(second),
    )
    assert.deepEqual(roundTrip, second)
  })

  it('second write then format cites the latest row, not the first', () => {
    const ref: { current: typeof first | null } = { current: null }
    writeCreatePlanQuoteRef(ref, first)
    const firstSend = formatCreatePlanQuoteUserText(ref.current!, '这条要改')
    writeCreatePlanQuoteRef(ref, (cur) => toggleCreatePlanQuote(cur, second))
    const secondSend = formatCreatePlanQuoteUserText(ref.current!, '这条要改')
    assert.match(firstSend, /id:i1/)
    assert.match(secondSend, /id:i2/)
    assert.doesNotMatch(secondSend, /id:i1/)
    assert.notEqual(firstSend, secondSend)
    writeCreatePlanQuoteRef(ref, null)
    assert.equal(ref.current, null)
  })
})
