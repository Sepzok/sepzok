import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { ChatMessage } from '../../types'
import {
  buildSessionDiagnostics,
  capInspectorMessages,
  collectErrorsFromMessages,
  inspectorMessageLooksLikeError,
  mergeErrorEntries,
  mergeSessionDiagnostics,
  toInspectorMessages,
} from './sessionDiagnostics.ts'
import { recordLlmUserTurn, resetLlmUserTurnForTests } from './llmUserTurn.ts'

afterEach(() => {
  resetLlmUserTurnForTests()
})

function msg(
  partial: Partial<ChatMessage> & Pick<ChatMessage, 'role' | 'content'>,
): ChatMessage {
  return {
    id: partial.id || `${partial.role}-${partial.content.slice(0, 12)}`,
    createdAt: partial.createdAt ?? 1,
    ...partial,
  }
}

describe('inspectorMessageLooksLikeError', () => {
  it('flags tool detail with an error heading', () => {
    assert.equal(
      inspectorMessageLooksLikeError({
        kind: 'tool',
        content: '没做成写入',
        detail: '工具 write_file\n错误\nSyntaxError: missing )',
      }),
      true,
    )
  })

  it('flags soft chat that kept the raw error in detail', () => {
    assert.equal(
      inspectorMessageLooksLikeError({
        kind: 'chat',
        content: '这一轮先停一下',
        detail: 'ApiRequestError: HTTP 503',
      }),
      true,
    )
  })

  it('does not flag ordinary assistant text', () => {
    assert.equal(
      inspectorMessageLooksLikeError({
        kind: 'assistant',
        content: '已经改好标题',
      }),
      false,
    )
  })
})

describe('toInspectorMessages / collectErrorsFromMessages', () => {
  it('keeps status, tool, ask, and raw error detail', () => {
    const rows = toInspectorMessages([
      msg({ role: 'user', content: '做一个待办', kind: 'chat' }),
      msg({
        role: 'system',
        content: '回复被截断，已抢救 2 个调用',
        kind: 'status',
      }),
      msg({
        role: 'assistant',
        content: '没做成预览',
        kind: 'tool',
        detail: '工具 check_preview\n错误\nReferenceError: x is not defined',
      }),
      msg({
        role: 'assistant',
        content: '先看看预览，还要改什么？',
        kind: 'ask',
        askPurpose: 'feedback',
      }),
      msg({
        role: 'assistant',
        content: '网络不太稳',
        kind: 'chat',
        detail: 'Failed to fetch',
      }),
    ])
    assert.equal(rows.length, 5)
    assert.equal(rows[1]?.kind, 'status')
    assert.equal(rows[2]?.error, true)
    assert.equal(rows[3]?.askPurpose, 'feedback')
    const errors = collectErrorsFromMessages(rows)
    assert.equal(errors.length, 3)
    assert.equal(errors[0]?.source, 'status')
    assert.equal(errors[1]?.source, 'tool')
    assert.equal(errors[2]?.source, 'agent')
    assert.match(errors[1]?.raw || '', /ReferenceError/)
  })

  it('clips write_file bodies out of session-detail rows', () => {
    const marker = 'INSPECTOR_WRITE_FILE_BODY'
    const rows = toInspectorMessages([
      msg({
        role: 'assistant',
        content: '已写入 index.html',
        kind: 'tool',
        detail: `工具 write_file\n参数 {"path":"index.html","content":"${marker}${'Z'.repeat(8_000)}"}\n结果\n已创建`,
      }),
    ])
    assert.doesNotMatch(rows[0]?.detail || '', new RegExp(marker))
    assert.ok((rows[0]?.detail || '').length <= 2_000)
  })
})

describe('capInspectorMessages', () => {
  it('keeps every error even when capping the rest', () => {
    const messages = Array.from({ length: 8 }, (_, i) =>
      msg({
        role: 'assistant',
        content: i === 0 ? '没做成写入' : `ok-${i}`,
        kind: i === 0 ? 'tool' : 'assistant',
        detail: i === 0 ? '工具 write_file\n错误\nbad' : undefined,
        createdAt: i + 1,
      }),
    )
    const capped = capInspectorMessages(toInspectorMessages(messages), 3)
    assert.equal(capped.length, 3)
    assert.equal(capped.some((m) => m.error && m.content.includes('没做成')), true)
  })
})

describe('buildSessionDiagnostics', () => {
  it('records why an unfinished run asked to continue', () => {
    const diag = buildSessionDiagnostics({
      messages: [
        msg({ role: 'user', content: '做一个待办', kind: 'chat' }),
        msg({
          role: 'system',
          content: '这轮先到这。点「继续」接着做。',
          kind: 'status',
        }),
      ],
      pendingContinue: {
        reason: 'effort_cap',
        lastUserPrompt: '做一个待办',
        lastAssistant: '这轮先到这。点「继续」接着做。',
        stoppedAt: 20,
      },
      endReason: 'effort_cap',
      summary: '这轮先到这。点「继续」接着做。',
      now: 20,
    })
    assert.equal(diag.stop?.reason, 'effort_cap')
    assert.equal(diag.stop?.message, '这轮先到这。点「继续」接着做。')
    assert.equal(diag.errors.length, 0)
  })

  it('merges extra errors without dropping earlier ones', () => {
    const prev = buildSessionDiagnostics({
      messages: [
        msg({
          role: 'assistant',
          content: '网络不太稳',
          kind: 'chat',
          detail: 'Failed to fetch',
          createdAt: 2,
        }),
      ],
    })
    const next = mergeErrorEntries(prev.errors, [
      { at: 3, source: 'tool', text: '预览失败', raw: 'ReferenceError: x' },
    ])
    assert.equal(next.length, 2)
    assert.equal(next[1]?.source, 'tool')
  })

  it('keeps the recorded llm user turn, not the display bubble', () => {
    recordLlmUserTurn(
      'Make a ledger\n\n[User-visible language] UI locale is en.',
    )
    const diag = buildSessionDiagnostics({
      messages: [msg({ role: 'user', content: '做一个账本', kind: 'chat' })],
    })
    assert.match(diag.llmUserTurn ?? '', /Make a ledger/)
    assert.match(diag.llmUserTurn ?? '', /User-visible language/)
    assert.doesNotMatch(diag.llmUserTurn ?? '', /做一个账本/)
    resetLlmUserTurnForTests()
  })

  it('keeps harness snapshots for every surface', () => {
    const harness = {
      surface: 'voxel' as const,
      reason: 'voxel-intent',
      harnessId: 'official.voxel',
      workspace: 'voxel',
      domain: 'voxel',
      studioMode: 'app',
      requirePreview: true,
      requireTests: 'never',
      previewHost: 'voxel',
      previewHostUsed: 'voxel',
      tools: ['write_file', 'check_preview'],
      pinned: false,
      resolveOk: true,
      trail: [
        {
          at: 1,
          surface: 'app' as const,
          harnessId: 'official.app',
          reason: 'app',
        },
        {
          at: 2,
          surface: 'voxel' as const,
          harnessId: 'official.voxel',
          reason: 'voxel-intent',
        },
      ],
    }
    const diag = buildSessionDiagnostics({
      messages: [msg({ role: 'user', content: '做一座岛', kind: 'chat' })],
      harness,
    })
    assert.equal(diag.harness?.surface, 'voxel')
    assert.equal(diag.harness?.harnessId, 'official.voxel')
    assert.equal(diag.harness?.trail.length, 2)
    const merged = mergeSessionDiagnostics(diag, {
      errors: [],
    })
    assert.equal(merged?.harness?.surface, 'voxel')
    const skin = buildSessionDiagnostics({
      messages: [],
      harness: { ...harness, surface: 'skin', harnessId: 'official.skin', workspace: 'skin', domain: 'skin', studioMode: 'skin', previewHost: 'run-host-bridge', trail: [] },
    })
    assert.equal(skin.harness?.surface, 'skin')
    for (const surface of ['app', 'scene', 'play', 'p3d', 'draw'] as const) {
      const row = buildSessionDiagnostics({
        messages: [],
        harness: {
          ...harness,
          surface,
          harnessId: `official.${surface}`,
          workspace: surface,
          domain: surface,
          studioMode: surface === 'scene' ? 'scene' : 'app',
          previewHost: surface === 'app' ? 'run' : surface,
          trail: [],
        },
      })
      assert.equal(row.harness?.surface, surface)
      assert.equal(row.harness?.harnessId, `official.${surface}`)
    }
  })
})
