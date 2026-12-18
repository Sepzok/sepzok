import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { BudgetMessage } from './contextBudget.ts'
import { estimateChars } from './contextBudget.ts'
import {
  CONVERSATION_SUMMARY_HEAD,
  GROWTH_RESUME_RATIO,
  HEADROOM_RATIO,
  LEGACY_CHECKPOINT_HEAD,
  buildCompactCheckpointContent,
  compactIfNeeded,
  countConversationSummaries,
  findCutIndex,
  isCompactCheckpoint,
  isConversationSummary,
  measureContextLayers,
  rebuildWithCheckpoint,
  shouldFoldConversation,
} from './compactCheckpoint.ts'

function readTurn(id: string, path: string, body: string): BudgetMessage[] {
  return [
    {
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id,
          type: 'function',
          function: {
            name: 'read_file',
            arguments: `{"path":"${path}"}`,
          },
        },
      ],
    },
    {
      role: 'tool',
      tool_call_id: id,
      content: `// 文件 ${path} · 共 10 行 · ${body.length} 字符 · 本次 1–10 行\n${body}`,
    },
  ]
}

function fatThread(hard: number): BudgetMessage[] {
  const chunk = 'z'.repeat(Math.floor(hard * 0.31))
  return [
    { role: 'system', content: 'sys' },
    { role: 'user', content: '做记账' },
    ...readTurn('a', 'a.js', chunk),
    { role: 'user', content: '改成待办' },
    ...readTurn('b', 'b.js', chunk),
    ...readTurn('c', 'c.js', chunk),
  ]
}

describe('buildCompactCheckpointContent', () => {
  it('puts the current request before earlier goals and is not a new task', () => {
    const text = buildCompactCheckpointContent({
      currentPrompt: '改成待办',
      earlierUsers: ['做记账'],
    })
    assert.equal(text.startsWith(CONVERSATION_SUMMARY_HEAD), true)
    assert.match(text, /不是新的用户要求/)
    assert.doesNotMatch(text, /请接着当前工作区继续/)
    const currentAt = text.indexOf('当前需求：')
    const earlierAt = text.indexOf('更早要求')
    assert.ok(currentAt >= 0 && earlierAt > currentAt)
    assert.match(text.slice(currentAt, earlierAt), /改成待办/)
    assert.doesNotMatch(text.slice(currentAt, earlierAt), /做记账/)
    assert.match(text.slice(earlierAt), /做记账/)
    assert.doesNotMatch(text, /上下文已满/)
  })
})

describe('isConversationSummary', () => {
  it('recognizes the new heading and the legacy checkpoint', () => {
    assert.equal(isConversationSummary(`${CONVERSATION_SUMMARY_HEAD}x`), true)
    assert.equal(isConversationSummary(`${LEGACY_CHECKPOINT_HEAD}x`), true)
    assert.equal(isCompactCheckpoint(`${LEGACY_CHECKPOINT_HEAD}x`), true)
    assert.equal(isConversationSummary('普通用户话'), false)
  })
})

describe('findCutIndex', () => {
  it('keeps assistant tool_calls with the following tool results', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'old' },
      ...readTurn('a', 'old.js', 'x'.repeat(200)),
      { role: 'user', content: 'now' },
      ...readTurn('b', 'new.js', 'y'.repeat(200)),
      ...readTurn('c', 'tail.js', 'z'.repeat(200)),
    ]
    const cut = findCutIndex(messages, { keepRecentChars: 80, minToolTurns: 2 })
    assert.ok(cut > 1)
    const tail = messages.slice(cut)
    for (let i = 0; i < tail.length; i++) {
      if (tail[i].role !== 'tool') continue
      assert.ok(i > 0)
      const prev = tail[i - 1]
      assert.equal(prev.role, 'assistant')
      assert.ok(prev.tool_calls?.length)
    }
    assert.ok(tail[0].role !== 'tool')
  })
})

describe('rebuildWithCheckpoint / compactIfNeeded', () => {
  it('rebuilds to system + one summary + tail', () => {
    const chunk = 'z'.repeat(4_000)
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: '做记账' },
      ...readTurn('a', 'a.js', chunk),
      { role: 'user', content: '改成待办' },
      ...readTurn('b', 'b.js', chunk),
      ...readTurn('c', 'c.js', chunk),
    ]
    const rebuilt = rebuildWithCheckpoint(
      messages,
      { currentPrompt: '改成待办', earlierUsers: ['做记账'] },
      { keepRecentChars: 500 },
    )
    assert.ok(rebuilt)
    assert.equal(rebuilt.messages[0].role, 'system')
    assert.equal(rebuilt.messages[0].content, 'sys')
    assert.equal(rebuilt.messages[1].role, 'user')
    assert.equal(isConversationSummary(rebuilt.messages[1].content), true)
    assert.equal(countConversationSummaries(rebuilt.messages), 1)
    const ckpt = String(rebuilt.messages[1].content)
    const currentAt = ckpt.indexOf('当前需求：')
    const earlierAt = ckpt.indexOf('更早要求')
    assert.ok(currentAt < earlierAt)
    assert.match(ckpt.slice(currentAt, earlierAt), /改成待办/)
    assert.match(ckpt, /不是新的用户要求/)
    assert.doesNotMatch(ckpt, /请接着当前工作区继续/)
    assert.ok(rebuilt.messages.length > 2)
    assert.notEqual(rebuilt.messages.length, 2)
  })

  it('folds at 90% of the compressible layer before hard overflow', () => {
    const hard = 10_000
    const messages = fatThread(hard)
    const before = estimateChars(messages)
    assert.ok(before < hard, 'fixture must sit under the hard cap')
    const layers = measureContextLayers(messages)
    assert.equal(shouldFoldConversation(layers, hard), true)
    const result = compactIfNeeded(messages, {
      budget: hard,
      fields: { currentPrompt: '改成待办' },
    })
    assert.equal(result.rebuilt, true)
    assert.equal(result.overBudget, false)
    assert.equal(result.messages[0].content, 'sys')
    assert.equal(isConversationSummary(result.messages[1].content), true)
    assert.equal(countConversationSummaries(result.messages), 1)
    assert.ok(result.messages.length > 2)
    assert.ok(result.chars <= hard * HEADROOM_RATIO)
    assert.ok(result.chars < hard * 0.85)
  })

  it('leaves headroom after a 350k-scale fold', () => {
    const hard = 350_000
    const result = compactIfNeeded(fatThread(hard), {
      budget: hard,
      fields: { currentPrompt: '改成待办' },
    })
    assert.equal(result.rebuilt, true)
    assert.ok(result.chars <= hard * HEADROOM_RATIO)
    assert.ok(result.chars < hard * 0.85)
    assert.equal(countConversationSummaries(result.messages), 1)
  })

  it('leaves headroom after an 8k fold', () => {
    const hard = 8_000
    const result = compactIfNeeded(fatThread(hard), {
      budget: hard,
      fields: { currentPrompt: '改成待办' },
    })
    assert.equal(result.rebuilt, true)
    const prefix = measureContextLayers(result.messages).prefix
    const cap =
      prefix > hard * HEADROOM_RATIO
        ? prefix + 4_000 + Math.max(64, Math.floor(hard * 0.22))
        : Math.floor(hard * HEADROOM_RATIO)
    assert.ok(result.chars <= cap)
    assert.ok(result.chars < hard * 0.85)
    assert.equal(countConversationSummaries(result.messages), 1)
  })

  it('merges a second fold into one summary layer', () => {
    const hard = 10_000
    const first = compactIfNeeded(fatThread(hard), {
      budget: hard,
      fields: { currentPrompt: '改成待办' },
    })
    assert.equal(first.rebuilt, true)
    const grown: BudgetMessage[] = [
      ...first.messages,
      { role: 'user', content: '再加深颜色' },
      ...readTurn('d', 'd.js', 'w'.repeat(3_200)),
      ...readTurn('e', 'e.js', 'w'.repeat(3_200)),
    ]
    const second = compactIfNeeded(grown, {
      budget: hard,
      fields: { currentPrompt: '再加深颜色' },
    })
    assert.equal(second.rebuilt, true)
    assert.equal(countConversationSummaries(second.messages), 1)
    assert.match(String(second.messages[1].content), /再加深颜色|改成待办/)
  })

  it('blocks a no-shrink fold until conversation grows 20%', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'only' },
    ]
    const once = compactIfNeeded(messages, {
      budget: 1,
      fields: { currentPrompt: 'only' },
    })
    assert.equal(once.rebuilt, false)
    assert.equal(once.blocked, true)
    const twice = compactIfNeeded(once.messages, {
      budget: 1,
      fields: { currentPrompt: 'only' },
      blocked: true,
      blockedConversationChars: once.blockedConversationChars,
    })
    assert.equal(twice.rebuilt, false)
    assert.equal(twice.blocked, true)
    const extra = 'n'.repeat(
      Math.ceil(once.blockedConversationChars * GROWTH_RESUME_RATIO) + 8,
    )
    const grown: BudgetMessage[] = [
      ...once.messages,
      { role: 'user', content: extra },
    ]
    const resumed = compactIfNeeded(grown, {
      budget: 1,
      fields: { currentPrompt: extra },
      blocked: true,
      blockedConversationChars: once.blockedConversationChars,
    })
    assert.equal(resumed.rebuilt, false)
    assert.equal(resumed.blocked, true)
    assert.ok(
      measureContextLayers(grown).conversation >=
        Math.ceil(once.blockedConversationChars * (1 + GROWTH_RESUME_RATIO)),
    )
  })

  it('does not fold twice in the same turn', () => {
    const hard = 10_000
    const first = compactIfNeeded(fatThread(hard), {
      budget: hard,
      fields: { currentPrompt: '改成待办' },
    })
    assert.equal(first.rebuilt, true)
    const again = compactIfNeeded(first.messages, {
      budget: hard,
      fields: { currentPrompt: '改成待办' },
      foldedThisTurn: true,
    })
    assert.equal(again.rebuilt, false)
  })

  it('keeps the system prefix unchanged', () => {
    const hard = 10_000
    const messages = fatThread(hard)
    const result = compactIfNeeded(messages, {
      budget: hard,
      fields: { currentPrompt: '改成待办' },
    })
    assert.equal(result.rebuilt, true)
    assert.equal(result.messages[0].content, messages[0].content)
  })
})
