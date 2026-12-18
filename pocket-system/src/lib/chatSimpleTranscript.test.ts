import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../types.ts'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  filterSimpleTranscript,
  isSimpleTranscriptMessage,
  nextTickerScrollTop,
  simpleTranscriptLine,
} from './chatSimpleTranscript.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> &
    Partial<ChatMessage>,
): ChatMessage {
  return {
    createdAt: 1,
    ...partial,
  }
}

describe('chatSimpleTranscript', () => {
  it('keeps user chat and assistant prose', () => {
    assert.equal(
      isSimpleTranscriptMessage(
        msg({ id: '1', role: 'user', content: 'hi', kind: 'chat' }),
      ),
      true,
    )
    assert.equal(
      isSimpleTranscriptMessage(
        msg({ id: '2', role: 'assistant', content: 'ok', kind: 'chat' }),
      ),
      true,
    )
    assert.equal(
      isSimpleTranscriptMessage(
        msg({
          id: '3',
          role: 'assistant',
          content: 'note',
          kind: 'assistant',
        }),
      ),
      true,
    )
    assert.equal(
      isSimpleTranscriptMessage(
        msg({
          id: 'ask',
          role: 'assistant',
          content: '选哪个？',
          kind: 'ask',
        }),
      ),
      true,
    )
    assert.equal(
      isSimpleTranscriptMessage(
        msg({
          id: 'prompt',
          role: 'assistant',
          content: '做好了。',
          kind: 'prompt',
          promptPurpose: 'tip',
        }),
      ),
      true,
    )
    assert.equal(
      isSimpleTranscriptMessage(
        msg({ id: '4', role: 'user', content: 'legacy' }),
      ),
      true,
    )
    assert.equal(
      isSimpleTranscriptMessage(
        msg({
          id: 'brief',
          role: 'assistant',
          content: '大约 2 分钟',
          kind: 'brief',
        }),
      ),
      true,
    )
  })

  it('hides thinking, tool, status, usage', () => {
    for (const kind of ['thinking', 'tool', 'status', 'usage'] as const) {
      assert.equal(
        isSimpleTranscriptMessage(
          msg({
            id: kind,
            role: 'assistant',
            content: kind,
            kind,
          }),
        ),
        false,
        kind,
      )
    }
  })

  it('filters a mixed transcript', () => {
    const filtered = filterSimpleTranscript([
      msg({ id: 'u', role: 'user', content: 'hi', kind: 'chat' }),
      msg({
        id: 't',
        role: 'assistant',
        content: 'think',
        kind: 'thinking',
      }),
      msg({ id: 'tool', role: 'assistant', content: 'read', kind: 'tool' }),
      msg({ id: 'a', role: 'assistant', content: 'done', kind: 'chat' }),
      msg({ id: 's', role: 'system', content: 'status', kind: 'status' }),
    ])
    assert.deepEqual(
      filtered.map((m) => m.id),
      ['u', 'a'],
    )
  })

  it('hides a mid-turn fail hint after later assistant prose', () => {
    const filtered = filterSimpleTranscript([
      msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
      msg({
        id: 'h',
        role: 'assistant',
        content: '出了点问题，请再试一次。',
        kind: 'hint',
        detail: 'TypeError: x is not a function',
      }),
      msg({ id: 'a', role: 'assistant', content: '已经修好合计。', kind: 'chat' }),
    ])
    assert.deepEqual(
      filtered.map((m) => m.id),
      ['u', 'a'],
    )
  })

  it('keeps a fail hint when it is the last user-facing line', () => {
    const filtered = filterSimpleTranscript([
      msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
      msg({
        id: 'h',
        role: 'assistant',
        content: '出了点问题，请再试一次。',
        kind: 'hint',
        detail: 'TypeError: x is not a function',
      }),
    ])
    assert.deepEqual(
      filtered.map((m) => m.id),
      ['u', 'h'],
    )
  })

  it('drops off-locale assistant asides but keeps wrap-up chat', () => {
    setLocaleForTests('zh-CN')
    const filtered = filterSimpleTranscript([
      msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
      msg({
        id: 'a',
        role: 'assistant',
        content: "I'll check the workspace first, then draft the plan.",
        kind: 'assistant',
      }),
      msg({
        id: 'c',
        role: 'assistant',
        content: 'Done. Tap Edit app.',
        kind: 'chat',
      }),
      msg({
        id: 'zh',
        role: 'assistant',
        content: '先搭记账列表',
        kind: 'assistant',
      }),
    ])
    assert.deepEqual(
      filtered.map((m) => m.id),
      ['u', 'c', 'zh'],
    )
  })

  it('keeps line breaks and collapses other whitespace', () => {
    assert.equal(simpleTranscriptLine('  hello\n  world  '), 'hello\nworld')
    assert.equal(simpleTranscriptLine('a \n\n\n b'), 'a\n\nb')
    assert.equal(simpleTranscriptLine('\n'), '')
  })

  it('steps ticker scroll one line at a time', () => {
    assert.equal(nextTickerScrollTop(0, 40, 20), 20)
    assert.equal(nextTickerScrollTop(20, 40, 20), 40)
    assert.equal(nextTickerScrollTop(36, 40, 20), 40)
    assert.equal(nextTickerScrollTop(40, 40, 20), 40)
    assert.equal(nextTickerScrollTop(0, 0, 20), 0)
    assert.equal(nextTickerScrollTop(0, 10, 0), 1)
  })
})
