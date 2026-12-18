import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../types.ts'
import {
  applyToolEndToMessages,
  collapseToolStartEndPairs,
  groupChatMessages,
} from './chatMessageGroups.ts'

function msg(
  content: string,
  kind: ChatMessage['kind'] = 'tool',
  extra?: Partial<ChatMessage>,
): ChatMessage {
  return {
    id: extra?.id || content,
    role: extra?.role || 'assistant',
    content,
    createdAt: extra?.createdAt ?? 1,
    kind,
    detail: extra?.detail,
  }
}

describe('applyToolEndToMessages', () => {
  it('replaces trailing in-progress tool with end bubble', () => {
    const start = msg('正在读取 a.js', 'tool', { id: 's', detail: 'args' })
    const end = msg('已读取 a.js', 'tool', {
      id: 'e',
      detail: 'result',
      createdAt: 2,
    })
    const next = applyToolEndToMessages([start], end)
    assert.equal(next.length, 1)
    assert.equal(next[0]!.id, 's')
    assert.equal(next[0]!.content, '已读取 a.js')
    assert.equal(next[0]!.detail, 'result')
    assert.equal(next[0]!.createdAt, 2)
  })

  it('appends when no in-progress tool is present', () => {
    const prev = msg('已读取 a.js', 'tool', { id: 'ok' })
    const end = msg('已写入 b.js', 'tool', { id: 'e' })
    const next = applyToolEndToMessages([prev], end)
    assert.equal(next.length, 2)
    assert.equal(next[1]!.id, 'e')
  })

  it('does not replace across a non-tool message', () => {
    const start = msg('正在读取 a.js', 'tool', { id: 's' })
    const chat = msg('中间插话', 'assistant', { id: 'c' })
    const end = msg('已读取 a.js', 'tool', { id: 'e' })
    const next = applyToolEndToMessages([start, chat], end)
    assert.equal(next.length, 3)
    assert.equal(next[2]!.id, 'e')
  })
})

describe('collapseToolStartEndPairs', () => {
  it('keeps only settled row for adjacent start/end', () => {
    const out = collapseToolStartEndPairs([
      msg('正在读取 a.js', 'tool', { id: 's' }),
      msg('已读取 a.js', 'tool', { id: 'e' }),
    ])
    assert.deepEqual(
      out.map((m) => m.id),
      ['e'],
    )
  })

  it('keeps lone in-progress row', () => {
    const out = collapseToolStartEndPairs([
      msg('正在读取 a.js', 'tool', { id: 's' }),
    ])
    assert.equal(out.length, 1)
    assert.equal(out[0]!.id, 's')
  })

  it('keeps failure row after in-progress', () => {
    const out = collapseToolStartEndPairs([
      msg('正在修改 a.js', 'tool', { id: 's' }),
      msg('失败：修改文件 — boom', 'tool', { id: 'err' }),
    ])
    assert.deepEqual(
      out.map((m) => m.id),
      ['err'],
    )
  })
})

describe('groupChatMessages', () => {
  it('returns empty for empty input', () => {
    assert.deepEqual(groupChatMessages([]), [])
  })

  it('groups consecutive tools after pair collapse', () => {
    const groups = groupChatMessages([
      msg('你好', 'chat', { id: 'u', role: 'user' }),
      msg('正在读取 a.js', 'tool', { id: 's1' }),
      msg('已读取 a.js', 'tool', { id: 'e1' }),
      msg('正在写入 b.js', 'tool', { id: 's2' }),
      msg('已写入 b.js', 'tool', { id: 'e2' }),
      msg('逐步推理…', 'thinking', { id: 't' }),
    ])
    assert.equal(groups.length, 3)
    assert.equal(groups[0]!.type, 'single')
    assert.equal(groups[1]!.type, 'tool-run')
    if (groups[1]!.type === 'tool-run') {
      assert.deepEqual(
        groups[1].messages.map((m) => m.id),
        ['e1', 'e2'],
      )
    }
    assert.equal(groups[2]!.type, 'single')
  })

  it('splits tool runs around non-tool messages', () => {
    const groups = groupChatMessages([
      msg('已读取 a.js', 'tool', { id: 'e1' }),
      msg('说明一下', 'assistant', { id: 'a' }),
      msg('已写入 b.js', 'tool', { id: 'e2' }),
    ])
    assert.equal(groups.length, 3)
    assert.equal(groups[0]!.type, 'tool-run')
    assert.equal(groups[1]!.type, 'single')
    assert.equal(groups[2]!.type, 'tool-run')
  })
})
