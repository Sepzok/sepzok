import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CONVERSATION_SUMMARY_HEAD } from '../agent/compactCheckpoint.ts'
import type { ChatMessage } from '../../types'
import { historyForStudioRun, segmentSeedFromMessages } from './history.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> & Partial<ChatMessage>,
): ChatMessage {
  return { createdAt: 1, ...partial }
}

describe('history after a segment cut', () => {
  it('gives the model a summary and not the previous messages', () => {
    const oldLine = 'OLD_SEGMENT_LINE_SHOULD_NOT_BE_A_MESSAGE'
    const seed = segmentSeedFromMessages(
      [
        msg({ id: 'u', role: 'user', content: '做一页记账' }),
        msg({ id: 'a', role: 'assistant', content: oldLine }),
      ],
      '记下开支',
    )
    assert.ok(seed)
    const next = msg({ id: 'n', role: 'user', content: '再加上分类' })
    const history = historyForStudioRun({
      messages: [next],
      pendingSegmentSeed: seed,
      files: { 'index.html': '<div>账本</div>' },
      entry: 'index.html',
    })
    assert.equal(history[0]?.id, 'follow-up-context-seed')
    assert.match(history[0]?.content || '', new RegExp(CONVERSATION_SUMMARY_HEAD))
    assert.equal(
      history.filter((m) => m.content === oldLine).length,
      0,
    )
    assert.equal(history[history.length - 1]?.content, '再加上分类')
  })

  it('leaves an ordinary turn unchanged when nothing was cut', () => {
    const messages = [msg({ id: 'n', role: 'user', content: '继续' })]
    const history = historyForStudioRun({ messages })
    assert.deepEqual(history, messages)
  })
})