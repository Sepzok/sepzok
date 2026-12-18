import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { setLocaleForTests } from '../../lib/i18n/runtime.ts'
import {
  CHAT_PREVIEW_MAX,
  THINKING_PREVIEW_MAX,
  bubbleClassName,
  formatBubbleClock,
  messageLabel,
  processMessageFold,
  transcriptHasAsk,
} from './studioChatHelpers.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

describe('messageLabel', () => {
  it('labels choice notes and create-assistant chat separately', () => {
    assert.equal(
      messageLabel({
        id: 'c',
        role: 'user',
        content: '浅色',
        createdAt: 1,
        kind: 'choice',
      }),
      '记录',
    )
    assert.equal(
      messageLabel({
        id: 'a',
        role: 'assistant',
        content: '先搭骨架',
        createdAt: 1,
        kind: 'chat',
      }),
      '创作助手',
    )
    assert.doesNotMatch(
      messageLabel({
        id: 'a',
        role: 'assistant',
        content: '先搭骨架',
        createdAt: 1,
        kind: 'chat',
      }),
      /随造/,
    )
    assert.match(bubbleClassName({
      id: 'c',
      role: 'user',
      content: '浅色',
      createdAt: 1,
      kind: 'choice',
    }), /bubble-choice/)
  })
})

describe('transcriptHasAsk', () => {
  it('finds an ask even when it is not the last message', () => {
    assert.equal(
      transcriptHasAsk(
        [
          { role: 'assistant', kind: 'ask', content: '先看看预览，还要改什么？' },
          { role: 'system', kind: 'status', content: '先停一下，等你选一下' },
        ],
        '先看看预览，还要改什么？',
      ),
      true,
    )
  })

  it('rejects a different question or a non-ask bubble', () => {
    assert.equal(
      transcriptHasAsk(
        [{ role: 'assistant', kind: 'ask', content: '红还是蓝？' }],
        '先看看预览，还要改什么？',
      ),
      false,
    )
    assert.equal(
      transcriptHasAsk(
        [
          {
            role: 'assistant',
            kind: 'chat',
            content: '先看看预览，还要改什么？',
          },
        ],
        '先看看预览，还要改什么？',
      ),
      false,
    )
  })
})

describe('processMessageFold', () => {
  it('folds when chars or lines exceed the kind cap', () => {
    assert.deepEqual(processMessageFold('短', 'tool'), {
      needsFold: false,
      clampClass: 'bubble-body-clamp-4',
    })
    assert.equal(
      processMessageFold('x'.repeat(CHAT_PREVIEW_MAX), 'tool').needsFold,
      false,
    )
    assert.equal(
      processMessageFold('x'.repeat(CHAT_PREVIEW_MAX + 1), 'tool').needsFold,
      true,
    )
    assert.equal(
      processMessageFold(['一', '二', '三', '四'].join('\n'), 'status').needsFold,
      false,
    )
    assert.equal(
      processMessageFold(['一', '二', '三', '四', '五'].join('\n'), 'status')
        .needsFold,
      true,
    )
    assert.deepEqual(processMessageFold('短\n行\n多', 'thinking'), {
      needsFold: true,
      clampClass: 'bubble-body-clamp-2',
    })
    assert.equal(
      processMessageFold('x'.repeat(THINKING_PREVIEW_MAX), 'thinking').needsFold,
      false,
    )
    assert.equal(
      processMessageFold('x'.repeat(THINKING_PREVIEW_MAX + 1), 'thinking')
        .needsFold,
      true,
    )
  })

  it('does not treat only char length as the fold rule', () => {
    const shortTall = processMessageFold('a\nb\nc\nd\ne', 'chat')
    assert.equal(shortTall.needsFold, true)
    assert.equal(shortTall.clampClass, 'bubble-body-clamp-4')
    assert.equal(processMessageFold('a\nb', 'thinking').needsFold, false)
    assert.equal(
      processMessageFold(['一', '二', '三', '四', '五'].join('\n'), 'plan')
        .needsFold,
      false,
    )
    assert.equal(
      processMessageFold('x'.repeat(CHAT_PREVIEW_MAX + 80), 'plan').needsFold,
      false,
    )
  })
})

describe('formatBubbleClock', () => {
  it('appends speed when usage is measurable', () => {
    const line = formatBubbleClock({
      id: 'm1',
      role: 'assistant',
      content: '好',
      createdAt: Date.parse('2026-08-26T12:00:00+08:00'),
      usage: {
        promptTokens: 0,
        completionTokens: 24,
        totalTokens: 24,
        completionMs: 2000,
      },
    })
    assert.match(line, /12 词元\/秒$/)
  })

  it('stays time-only when speed cannot be computed', () => {
    const line = formatBubbleClock({
      id: 'm2',
      role: 'assistant',
      content: '好',
      createdAt: Date.parse('2026-08-26T12:00:00+08:00'),
    })
    assert.doesNotMatch(line, /词元/)
  })
})
