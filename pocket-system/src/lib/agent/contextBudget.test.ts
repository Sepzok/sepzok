import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CONTEXT_CHAR_BUDGET,
  CONTEXT_SOFT_CHAR_BUDGET,
  compactToolMessages,
  dropOldestToolTurns,
  ensureContextBudget,
  estimateChars,
  fitContextToByteBudget,
  formatFileSize,
  truncateAgedToolResults,
  trimEarlyChatMessages,
  workspaceFileSummary,
  type BudgetMessage,
} from './contextBudget.ts'

function toolText(
  content: Extract<BudgetMessage, { role: 'tool' }>['content'],
): string {
  if (typeof content !== 'string') throw new Error('expected string tool content')
  return content
}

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

describe('estimateChars', () => {
  it('sums content and tool_call arguments', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'abc' },
      {
        role: 'assistant',
        content: 'hi',
        tool_calls: [
          {
            id: '1',
            type: 'function',
            function: { name: 'read_file', arguments: '{"path":"a"}' },
          },
        ],
      },
      { role: 'tool', tool_call_id: '1', content: 'xxxx' },
    ]
    assert.equal(estimateChars(messages), 3 + 2 + 'read_file'.length + '{"path":"a"}'.length + 4)
  })
})

describe('compactToolMessages', () => {
  it('ages older read_file results and keeps the latest two', () => {
    const messages: BudgetMessage[] = [{ role: 'user', content: 'go' }]
    for (let i = 1; i <= 4; i++) {
      messages.push(...readTurn(`r${i}`, `f${i}.js`, '1|line'))
    }

    const out = compactToolMessages(messages, { keepRecentReads: 2 })
    const toolContents = out
      .filter((m): m is Extract<BudgetMessage, { role: 'tool' }> => m.role === 'tool')
      .map((m) => m.content)

    assert.equal(toolContents.length, 4)
    assert.match(toolText(toolContents[0]), /^\[已读 f1\.js/)
    assert.match(toolText(toolContents[1]), /^\[已读 f2\.js/)
    assert.match(toolText(toolContents[2]), /\/\/ 文件 f3\.js/)
    assert.match(toolText(toolContents[3]), /\/\/ 文件 f4\.js/)
  })

  it('does not age non-read tool results', () => {
    const messages: BudgetMessage[] = [
      {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id: 'w1',
            type: 'function',
            function: { name: 'write_file', arguments: '{}' },
          },
        ],
      },
      { role: 'tool', tool_call_id: 'w1', content: '已写入 x' },
    ]
    const out = compactToolMessages(messages, { keepRecentReads: 0 })
    assert.equal((out[1] as { content: string }).content, '已写入 x')
  })
})

describe('truncateAgedToolResults', () => {
  it('truncates older large non-read tool results', () => {
    const huge = 'y'.repeat(3000)
    const messages: BudgetMessage[] = [{ role: 'user', content: 'go' }]
    for (let i = 1; i <= 3; i++) {
      const id = `g${i}`
      messages.push({
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id,
            type: 'function',
            function: { name: 'grep_file', arguments: '{}' },
          },
        ],
      })
      messages.push({
        role: 'tool',
        tool_call_id: id,
        content: huge,
      })
    }

    const out = truncateAgedToolResults(messages, { keepRecent: 1, maxChars: 500 })
    const tools = out.filter(
      (m): m is Extract<BudgetMessage, { role: 'tool' }> => m.role === 'tool',
    )
    assert.match(toolText(tools[0].content), /^\[已压缩 grep_file/)
    assert.match(toolText(tools[1].content), /^\[已压缩 grep_file/)
    assert.equal(tools[2].content, huge)
  })
})

describe('dropOldestToolTurns', () => {
  it('drops oldest assistant+tool pairs as a unit', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'please' },
      ...readTurn('r1', 'a.js', 'aaa'),
      ...readTurn('r2', 'b.js', 'bbb'),
      ...readTurn('r3', 'c.js', 'ccc'),
    ]
    const out = dropOldestToolTurns(messages, {
      keepRecentTurns: 1,
      budget: 0,
    })
    const tools = out.filter((m) => m.role === 'tool')
    assert.equal(tools.length, 1)
    assert.equal(
      (tools[0] as { content: string }).content.includes('c.js'),
      true,
    )
    assert.equal(out[0].role, 'system')
    assert.equal(out[1].role, 'user')
  })

  it('keeps a user message sitting between dropped tool turns', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: '做一个待办' },
      ...readTurn('r1', 'a.js', 'aaa'),
      { role: 'user', content: '改成浅色' },
      ...readTurn('r2', 'b.js', 'bbb'),
      ...readTurn('r3', 'c.js', 'ccc'),
    ]
    const out = dropOldestToolTurns(messages, {
      keepRecentTurns: 1,
      budget: 0,
    })
    assert.deepEqual(
      out.filter((m) => m.role === 'user').map((m) => m.content),
      ['做一个待办', '改成浅色'],
    )
    const tools = out.filter((m) => m.role === 'tool')
    assert.equal(tools.length, 1)
    assert.ok((tools[0] as { content: string }).content.includes('c.js'))
  })
})

describe('trimEarlyChatMessages', () => {
  it('removes early assistants but keeps every user including the middle one', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'old1' },
      { role: 'assistant', content: 'ans1' },
      { role: 'user', content: 'middle' },
      { role: 'assistant', content: 'ans2' },
      { role: 'user', content: 'current' },
      ...readTurn('r1', 'a.js', 'x'),
    ]
    const out = trimEarlyChatMessages(messages, { budget: 0 })
    assert.equal(out[0].role, 'system')
    assert.deepEqual(
      out.filter((m) => m.role === 'user').map((m) => m.content),
      ['old1', 'middle', 'current'],
    )
    assert.ok(!out.some((m) => m.role === 'assistant' && m.content === 'ans1'))
    assert.ok(!out.some((m) => m.role === 'assistant' && m.content === 'ans2'))
  })

  it('still keeps all users when protectPinnedUser is false', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'old1' },
      { role: 'assistant', content: 'ans1' },
      { role: 'user', content: 'current' },
      ...readTurn('r1', 'a.js', 'x'),
    ]
    const out = trimEarlyChatMessages(messages, {
      budget: 0,
      protectPinnedUser: false,
    })
    assert.deepEqual(
      out.filter((m) => m.role === 'user').map((m) => m.content),
      ['old1', 'current'],
    )
  })
})

describe('ensureContextBudget', () => {
  it('marks overBudget when still large after compact', () => {
    const huge = 'x'.repeat(CONTEXT_CHAR_BUDGET + 1000)
    const messages: BudgetMessage[] = [
      { role: 'system', content: huge },
      { role: 'user', content: 'hi' },
    ]
    const result = ensureContextBudget(messages)
    assert.equal(result.overBudget, true)
    assert.equal(result.compacted, false)
  })

  it('does not claim compacted when nothing changed', () => {
    const pad = 'p'.repeat(CONTEXT_CHAR_BUDGET + 100)
    const messages: BudgetMessage[] = [
      { role: 'system', content: pad },
      { role: 'user', content: 'hi' },
    ]
    const result = ensureContextBudget(messages)
    assert.equal(result.compacted, false)
    assert.equal(result.overBudget, true)
  })

  it('keeps every user message after compacting oversized tool results', () => {
    const hard = 80_000
    const chunk = 'z'.repeat(12_000)
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: '做一个待办' },
      { role: 'assistant', content: '先列结构' },
      { role: 'user', content: '用浅色' },
      { role: 'assistant', content: '记下浅色' },
      { role: 'user', content: '再加搜索' },
    ]
    for (let i = 1; i <= 10; i++) {
      messages.push(...readTurn(`r${i}`, `f${i}.js`, chunk))
    }
    assert.ok(estimateChars(messages) > hard)
    const result = ensureContextBudget(messages, { budget: hard })
    assert.equal(result.overBudget, false)
    assert.equal(result.compacted, true)
    assert.deepEqual(
      result.messages.filter((m) => m.role === 'user').map((m) => m.content),
      ['做一个待办', '用浅色', '再加搜索'],
    )
  })

  it('recovers under budget by aging reads and dropping old turns', () => {
    const hard = 80_000
    const chunk = 'z'.repeat(12_000)
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'build app' },
    ]
    for (let i = 1; i <= 10; i++) {
      messages.push(...readTurn(`r${i}`, `f${i}.js`, chunk))
    }

    assert.ok(estimateChars(messages) > hard)
    const result = ensureContextBudget(messages, { budget: hard })
    assert.equal(result.overBudget, false)
    assert.equal(result.compacted, true)
    assert.ok(result.chars <= hard)
  })

  it('recovers when bloat is non-read tool results', () => {
    const hard = 80_000
    const huge = 'g'.repeat(20_000)
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'search' },
    ]
    for (let i = 1; i <= 6; i++) {
      const id = `g${i}`
      messages.push({
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id,
            type: 'function',
            function: { name: 'grep_file', arguments: '{}' },
          },
        ],
      })
      messages.push({ role: 'tool', tool_call_id: id, content: huge })
    }

    assert.ok(estimateChars(messages) > hard)
    const result = ensureContextBudget(messages, { budget: hard })
    assert.equal(result.overBudget, false)
    assert.equal(result.compacted, true)
    assert.equal(result.softOnly, false)
  })

  it('soft-compacts aged reads before hard budget', () => {
    const hard = 80_000
    const soft = Math.floor(hard * 0.85)
    const chunk = 'z'.repeat(9_000)
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'edit' },
    ]
    for (let i = 1; i <= 8; i++) {
      messages.push(...readTurn(`r${i}`, `f${i}.js`, chunk))
    }
    const before = estimateChars(messages)
    assert.ok(before > soft)
    assert.ok(before <= hard)

    const result = ensureContextBudget(messages, { budget: hard, softBudget: soft })
    assert.equal(result.overBudget, false)
    assert.equal(result.compacted, true)
    assert.equal(result.softOnly, true)
    assert.ok(result.chars < before)
  })

  it('skips soft compact when skipSoft is true (hysteresis)', () => {
    const hard = 80_000
    const soft = Math.floor(hard * 0.85)
    const chunk = 'z'.repeat(9_000)
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'edit' },
    ]
    for (let i = 1; i <= 8; i++) {
      messages.push(...readTurn(`r${i}`, `f${i}.js`, chunk))
    }
    const before = estimateChars(messages)
    assert.ok(before > soft)
    assert.ok(before <= hard)
    const result = ensureContextBudget(messages, {
      budget: hard,
      softBudget: soft,
      skipSoft: true,
    })
    assert.equal(result.compacted, false)
    assert.equal(result.chars, before)
    assert.equal(result.overBudget, false)
  })

  it('skips soft compact when under soft budget', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
      ...readTurn('r1', 'a.js', 'small'),
    ]
    const result = ensureContextBudget(messages)
    assert.equal(result.compacted, false)
    assert.equal(result.softOnly, false)
    assert.equal(result.overBudget, false)
  })
})

describe('fitContextToByteBudget', () => {
  it('leaves small threads alone', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'hi' },
    ]
    const result = fitContextToByteBudget(messages, 8_000)
    assert.equal(result.compacted, false)
    assert.equal(result.overBudget, false)
    assert.equal(result.messages.length, 2)
  })

  it('compacts oversized tool trails to fit a byte cap', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'build' },
    ]
    for (let i = 1; i <= 8; i++) {
      messages.push(...readTurn(`r${i}`, `f${i}.js`, 'z'.repeat(12_000)))
    }
    const rawBytes = new TextEncoder().encode(JSON.stringify(messages)).length
    const result = fitContextToByteBudget(messages, Math.floor(rawBytes * 0.35))
    assert.equal(result.compacted, true)
    assert.equal(result.overBudget, false)
    const nextBytes = new TextEncoder().encode(JSON.stringify(result.messages)).length
    assert.ok(nextBytes < rawBytes)
  })

  it('does not JSON.stringify the thread to measure', () => {
    const messages: BudgetMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'x'.repeat(20_000) },
    ]
    const orig = JSON.stringify
    let stringifyCalls = 0
    JSON.stringify = ((...args: Parameters<typeof JSON.stringify>) => {
      stringifyCalls += 1
      return orig(...args)
    }) as typeof JSON.stringify
    try {
      const result = fitContextToByteBudget(messages, 8_000)
      assert.equal(result.compacted, true)
      assert.equal(stringifyCalls, 0)
    } finally {
      JSON.stringify = orig
    }
  })
})

describe('workspaceFileSummary', () => {
  it('formats path and size', () => {
    const summary = workspaceFileSummary({
      'index.html': '<html></html>',
      'main.js': 'a'.repeat(2048),
    })
    assert.match(summary, /index\.html\(\d+B\)/)
    assert.match(summary, /main\.js\(/)
    assert.equal(formatFileSize(500), '500B')
    assert.equal(formatFileSize(2048), '2.0KB')
  })

  it('sizes a large data URL from string.length without encoding the body', () => {
    const body = `data:image/png;base64,${'A'.repeat(200_000)}`
    const orig = TextEncoder.prototype.encode
    let encodeCalls = 0
    TextEncoder.prototype.encode = function encode(input?: string) {
      encodeCalls += 1
      return orig.call(this, input)
    }
    try {
      const summary = workspaceFileSummary({ 'ref.png': body })
      assert.equal(summary, `ref.png(${formatFileSize(body.length)})`)
      assert.equal(encodeCalls, 0)
    } finally {
      TextEncoder.prototype.encode = orig
    }
  })
})
