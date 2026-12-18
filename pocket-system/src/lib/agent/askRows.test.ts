import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  askRowsNeedRewrite,
  normalizeAskRows,
} from './askRows.ts'

describe('askRows', () => {
  it('keeps at most three everyday rows', () => {
    const rows = normalizeAskRows([
      { label: '自动整理', detail: '写完收成一条' },
      { label: '按住说话', detail: '不用说字对着说' },
      { label: '读出来', detail: '点一下听回复' },
      { label: '第四项', detail: '不应出现' },
    ])
    assert.equal(rows?.length, 3)
    assert.equal(rows?.[0]?.label, '自动整理')
    assert.equal(askRowsNeedRewrite(rows), null)
  })

  it('rejects jargon in the confirm table', () => {
    assert.match(
      askRowsNeedRewrite([
        { label: '官方对话', detail: '走授权网关' },
      ]) || '',
      /确认表/,
    )
    assert.equal(
      askRowsNeedRewrite([{ label: '按住说话', detail: '不用说字对着说' }]),
      null,
    )
  })
})
