import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildContextRolloverMessages,
  estimateMessageBytesWithoutStringify,
  firstUserText,
  forceFitRolloverMessages,
  lastAssistantText,
  messagesJsonBytes,
  payloadRetryLimits,
} from './contextRollover.ts'
import { extractImageDataUrls } from '../llm/messageContent.ts'

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const FAT_PNG = `data:image/png;base64,${'A'.repeat(12_000)}`
import type { BudgetMessage } from './contextBudget.ts'

describe('contextRollover', () => {
  it('keeps the system prefix and packs goal / brief / files', () => {
    const system: BudgetMessage = { role: 'system', content: 'FIXED_SYSTEM' }
    const out = buildContextRolloverMessages({
      system,
      goal: '做摩斯电台',
      currentPrompt: '预览报 SyntaxError，修好',
      taskBrief: '目标：摩斯电台\n待做：修语法',
      files: { 'index.html': '<html>', 'main.js': 'x' },
      entry: 'index.html',
      lastAssistant: '准备改 main.js',
      toolLogTail: 'read_file main.js\nedit_file main.js',
      previewNote: '预览未通过',
    })
    assert.equal(out.length, 2)
    assert.equal(out[0], system)
    assert.equal(out[0].content, 'FIXED_SYSTEM')
    const user = String(out[1].content)
    assert.match(user, /对话摘要/)
    assert.match(user, /不是新的用户要求/)
    assert.doesNotMatch(user, /请接着当前工作区继续/)
    assert.doesNotMatch(user, /上下文已满|自动开新一轮/)
    const currentAt = user.indexOf('当前需求：')
    const earlierAt = user.indexOf('更早要求')
    assert.ok(currentAt >= 0)
    assert.ok(earlierAt > currentAt)
    assert.match(user.slice(currentAt, earlierAt), /SyntaxError/)
    assert.match(user.slice(earlierAt), /做摩斯电台/)
    assert.match(user, /修语法/)
    assert.match(user, /main\.js/)
    assert.match(user, /准备改 main\.js/)
    assert.match(user, /预览未通过/)
    assert.doesNotMatch(user, /FIXED_SYSTEM/)
    assert.doesNotMatch(user, /原目标：/)
  })

  it('keeps the recent tail after the checkpoint', () => {
    const system: BudgetMessage = { role: 'system', content: 'SYS' }
    const tail: BudgetMessage[] = [
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 't1',
            type: 'function',
            function: { name: 'read_file', arguments: '{"path":"a.js"}' },
          },
        ],
      },
      { role: 'tool', tool_call_id: 't1', content: 'ok' },
    ]
    const out = buildContextRolloverMessages({
      system,
      goal: '旧目标',
      currentPrompt: '修好预览',
      files: {},
      tail,
    })
    assert.equal(out[0].content, 'SYS')
    assert.match(String(out[1].content), /对话摘要/)
    assert.equal(out[2], tail[0])
    assert.equal(out[3], tail[1])
  })

  it('does not collapse a useful tail to [system, continue]', () => {
    const system: BudgetMessage = { role: 'system', content: 'SYS' }
    const oldTool: BudgetMessage = {
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id: 'old',
          type: 'function',
          function: { name: 'read_file', arguments: '{"path":"old.js"}' },
        },
      ],
    }
    const oldResult: BudgetMessage = {
      role: 'tool',
      tool_call_id: 'old',
      content: 'old'.repeat(4_000),
    }
    const recentTool: BudgetMessage = {
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id: 'new',
          type: 'function',
          function: { name: 'read_file', arguments: '{"path":"new.js"}' },
        },
      ],
    }
    const recentResult: BudgetMessage = {
      role: 'tool',
      tool_call_id: 'new',
      content: 'ok',
    }
    const out = forceFitRolloverMessages(
      {
        system,
        goal: '做记账',
        currentPrompt: '改成待办',
        files: {},
        tail: [oldTool, oldResult, recentTool, recentResult],
      },
      { maxChars: 2_400 },
    )
    assert.ok(out.length > 2)
    assert.match(String(out[1].content), /对话摘要/)
    assert.equal(out[out.length - 1], recentResult)
    assert.notEqual(out.length, 2)
  })

  it('keeps shrinking until the carry-over fits a tight budget', () => {
    const system: BudgetMessage = { role: 'system', content: 'SYS' }
    const huge = '目标内容'.repeat(400)
    const out = forceFitRolloverMessages(
      {
        system,
        goal: huge,
        currentPrompt: huge,
        taskBrief: huge,
        files: { 'a.js': 'x'.repeat(8000), 'b.js': 'y'.repeat(8000) },
        lastAssistant: huge,
        toolLogTail: huge,
      },
      { maxChars: 80 },
    )
    assert.equal(out[0], system)
    assert.ok(out.length >= 2)
    const chars = out.reduce(
      (n, m) => n + String(m.content || '').length,
      0,
    )
    assert.ok(chars <= 80, `expected <=80 chars, got ${chars}`)
    assert.doesNotMatch(String(out[1].content), /上下文已满/)
  })

  it('fits a byte cap by dropping file and history clips', () => {
    const system: BudgetMessage = { role: 'system', content: 'SYS' }
    const out = forceFitRolloverMessages(
      {
        system,
        goal: '做应用',
        currentPrompt: '修好预览',
        files: { 'index.html': '<html>' },
      },
      { maxBytes: 120 },
    )
    assert.ok(messagesJsonBytes(out) <= 120)
    assert.equal(out[0].content, 'SYS')
  })

  it('keeps current-turn images when the budget allows', () => {
    const system: BudgetMessage = { role: 'system', content: 'SYS' }
    const out = forceFitRolloverMessages(
      {
        system,
        goal: '做应用',
        currentPrompt: '按这张图改',
        files: { 'index.html': '<html>' },
        images: [TINY_PNG],
      },
      { maxChars: 8_000, maxBytes: 80_000 },
    )
    assert.deepEqual(extractImageDataUrls(out[1].content), [TINY_PNG])
  })

  it('drops images only after text clips still overflow a tight byte cap', () => {
    const system: BudgetMessage = { role: 'system', content: 'SYS' }
    const out = forceFitRolloverMessages(
      {
        system,
        goal: '做应用',
        currentPrompt: '按这张图改',
        files: {},
        images: [FAT_PNG, FAT_PNG],
      },
      { maxBytes: 2_000 },
    )
    assert.equal(extractImageDataUrls(out[1].content).length, 0)
    assert.ok(messagesJsonBytes(out) <= 2_000)
  })

  it('keeps as many images as the byte cap allows', () => {
    const system: BudgetMessage = { role: 'system', content: 'SYS' }
    const out = forceFitRolloverMessages(
      {
        system,
        goal: '做应用',
        currentPrompt: '看图',
        files: {},
        images: [TINY_PNG, FAT_PNG],
      },
      { maxBytes: 4_000 },
    )
    const kept = extractImageDataUrls(out[1].content)
    assert.ok(kept.length >= 1)
    assert.equal(kept[0], TINY_PNG)
    assert.ok(messagesJsonBytes(out) <= 4_000)
  })

  it('estimates bytes without calling JSON.stringify', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'SYS' },
      { role: 'user', content: 'hello' },
    ]
    const walked = estimateMessageBytesWithoutStringify(messages)
    assert.ok(walked > 0)
    const orig = JSON.stringify
    let stringifyCalls = 0
    JSON.stringify = ((...args: Parameters<typeof JSON.stringify>) => {
      stringifyCalls += 1
      return orig(...args)
    }) as typeof JSON.stringify
    try {
      const n = messagesJsonBytes(messages)
      assert.ok(Number.isFinite(n) && n > 0)
      assert.equal(n, walked)
      assert.equal(stringifyCalls, 0)
    } finally {
      JSON.stringify = orig
    }
  })

  it('tightens payload-retry limits and drops images on later steps', () => {
    const first = payloadRetryLimits(1, { maxChars: 400_000, maxBytes: 4_000_000 })
    const second = payloadRetryLimits(2, { maxChars: 400_000, maxBytes: 4_000_000 })
    assert.equal(first.dropImages, false)
    assert.ok(first.maxBytes < 4_000_000)
    assert.equal(second.dropImages, true)
    assert.ok(second.maxBytes < first.maxBytes)
  })

  it('reads first user and last assistant text', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: '先做列表' },
      { role: 'assistant', content: '好' },
      { role: 'assistant', content: '已加上删除' },
    ]
    assert.equal(firstUserText(messages), '先做列表')
    assert.equal(lastAssistantText(messages), '已加上删除')
  })
})
