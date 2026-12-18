import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  resolveNoToolCallsOutcome,
  resolvePageNoToolCallsOutcome,
} from './loopOutcome.ts'
import { appWorkHint } from './runners/hints.ts'
import type { WorkspaceState } from './tools/types.ts'

describe('resolveNoToolCallsOutcome', () => {
  it('ends after a mutating tool succeeded', () => {
    assert.equal(
      resolveNoToolCallsOutcome({
        workspaceMutated: true,
        hasFiles: true,
        hasAssistantText: false,
      }),
      'end',
    )
  })

  it('ends on prose-only when assistant gave a real answer (Q&A)', () => {
    assert.equal(
      resolveNoToolCallsOutcome({
        workspaceMutated: false,
        hasFiles: true,
        hasAssistantText: true,
      }),
      'end',
    )
  })

  it('rejects empty prose when starter files exist and nothing changed', () => {
    assert.equal(
      resolveNoToolCallsOutcome({
        workspaceMutated: false,
        hasFiles: true,
        hasAssistantText: false,
      }),
      'error_noop',
    )
  })

  it('rejects empty workspace with no tools and no text', () => {
    assert.equal(
      resolveNoToolCallsOutcome({
        workspaceMutated: false,
        hasFiles: false,
        hasAssistantText: false,
      }),
      'error_empty',
    )
  })
})

describe('resolvePageNoToolCallsOutcome', () => {
  it('retries prose-only once, then fails', () => {
    assert.equal(
      resolvePageNoToolCallsOutcome({
        workspaceMutated: false,
        hasAssistantText: true,
        retried: false,
      }),
      'retry',
    )
    assert.equal(
      resolvePageNoToolCallsOutcome({
        workspaceMutated: false,
        hasAssistantText: true,
        retried: true,
      }),
      'error_noop',
    )
  })

  it('ends after a mutating tool succeeded', () => {
    assert.equal(
      resolvePageNoToolCallsOutcome({
        workspaceMutated: true,
        hasAssistantText: true,
        retried: false,
      }),
      'end',
    )
  })
})

describe('official create no-tools retry', () => {
  it('does not teach <tool_call> XML', () => {
    const loop = readFileSync(
      new URL('./kernel/runToolLoop.ts', import.meta.url),
      'utf8',
    )
    const app = readFileSync(new URL('./runners/app.ts', import.meta.url), 'utf8')
    const hint = appWorkHint(
      {
        files: { 'index.html': '<main></main>' },
        meta: { name: 't', description: '', entry: 'index.html' },
      } as unknown as WorkspaceState,
      2048,
    )
    assert.doesNotMatch(hint, /<tool_call>/)
    assert.doesNotMatch(app, /<tool_call>/)
    assert.doesNotMatch(app, /retryNoToolTextOnce/)
    const decide = readFileSync(
      new URL('./kernel/loopDecide.ts', import.meta.url),
      'utf8',
    )
    const retryAt = decide.indexOf('上一轮没有工具调用')
    assert.ok(retryAt > 0)
    const retryBlock = decide.slice(retryAt, retryAt + 180)
    assert.doesNotMatch(retryBlock, /<tool_call>/)
    assert.match(loop, /decideNoToolCalls/)
  })
})
