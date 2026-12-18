import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../../types.ts'
import {
  catalogTailMessage,
  conversationFromChatText,
  conversationFromMessages,
  isAppConversation,
} from './conversationMeta.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> & Partial<ChatMessage>,
): ChatMessage {
  return { createdAt: 1, kind: 'chat', ...partial }
}

describe('conversationMeta', () => {
  it('takes the last simple transcript line', () => {
    const conv = conversationFromMessages([
      msg({ id: 'u', role: 'user', content: '做个记账', createdAt: 10 }),
      msg({ id: 't', role: 'assistant', content: '调用工具', kind: 'tool', createdAt: 11 }),
      msg({ id: 'a', role: 'assistant', content: '做好了', createdAt: 12 }),
    ])
    assert.deepEqual(conv, { preview: '做好了', at: 12, role: 'assistant' })
  })

  it('ignores empty and tool-only transcripts', () => {
    assert.equal(conversationFromMessages([]), undefined)
    assert.equal(
      conversationFromMessages([
        msg({ id: 't', role: 'assistant', content: 'x', kind: 'tool' }),
      ]),
      undefined,
    )
  })

  it('reads the last jsonl line without needing the rest', () => {
    const text = [
      JSON.stringify(msg({ id: 'u', role: 'user', content: '你好', createdAt: 3 })),
      JSON.stringify(msg({ id: 'a', role: 'assistant', content: '在的', createdAt: 4 })),
      '',
    ].join('\n')
    assert.deepEqual(conversationFromChatText(text), {
      preview: '在的',
      at: 4,
      role: 'assistant',
    })
    assert.equal(conversationFromChatText(''), undefined)
    assert.equal(conversationFromChatText('not-json\n'), undefined)
  })

  it('builds a display-only tail from the catalog stub', () => {
    assert.equal(catalogTailMessage({ preview: '  ', at: 1 }), null)
    assert.deepEqual(catalogTailMessage({ preview: '午饭面', at: 9, role: 'user' }), {
      id: 'catalog-tail',
      role: 'user',
      kind: 'chat',
      content: '午饭面',
      createdAt: 9,
    })
  })

  it('accepts catalog conversation objects', () => {
    assert.equal(isAppConversation({ preview: 'hi', at: 1 }), true)
    assert.equal(isAppConversation({ preview: 'hi' }), false)
  })

  it('uses the last create-IM idea or brief as the catalog preview', () => {
    const conv = conversationFromMessages([
      msg({ id: 'u', role: 'user', content: '出个点子', kind: 'idea', createdAt: 1 }),
      msg({
        id: 'a',
        role: 'assistant',
        content: '喝水提醒\n每天提醒喝水',
        kind: 'idea',
        createdAt: 2,
      }),
      msg({
        id: 'b',
        role: 'assistant',
        content: '大约 2 分钟',
        kind: 'brief',
        createdAt: 3,
      }),
    ])
    assert.deepEqual(conv, { preview: '大约 2 分钟', at: 3, role: 'assistant' })
  })
})
