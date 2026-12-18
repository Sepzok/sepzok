import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatLlmTraceCall,
  formatLlmTraceMessages,
  formatLlmTracePrefix,
  llmTraceVisibleLine,
} from './llmTraceView.ts'

const SYSTEM =
  '你是随造的轻应用开发 Agent（工具循环，风格类似 Pi coding agent）。'

describe('llmTraceView', () => {
  it('headlines request/response without dumping messages or the system prefix', () => {
    const request = formatLlmTraceCall({
      seq: 35,
      at: 1,
      kind: 'llm_request',
      payload: {
        turn: 7,
        reusedPrefix: true,
        prefix: [{ role: 'system', content: SYSTEM }],
        messages: [
          { role: 'system', content: SYSTEM },
          {
            role: 'user',
            content: '客厅节奏灯\n把手机麦克风对准音乐声',
          },
          { role: 'assistant', content: '' },
          {
            role: 'tool',
            content: `${'// 文件 main.js · 共 295 行'}\n${'a'.repeat(9000)}`,
          },
        ],
      },
    })
    const visible = llmTraceVisibleLine(request)
    assert.equal(visible.includes(SYSTEM), false)
    assert.equal(visible.includes('客厅节奏灯'), false)
    assert.match(visible, /llm_request/)
    assert.match(visible, /turn 7/)
    assert.match(visible, /messages 4/)
    assert.match(visible, /reusedPrefix/)
    assert.equal(request.folds.every((fold) => fold.defaultOpen === false), true)
    const messages = request.folds.find(
      (fold) => fold.labelKey === 'settings.sessions.llmTrace.fold.messages',
    )
    assert.ok(messages)
    assert.equal(messages.text.includes(SYSTEM), false)
    assert.match(messages.text, /1\. system · \d+/)
    assert.match(messages.text, /4\. tool · \d+/)
    assert.match(messages.text, /2\. user · 客厅节奏灯/)
    assert.equal(messages.text.includes('aaaaaaaa'), false)
    const payloadFold = request.folds.find(
      (fold) => fold.labelKey === 'settings.sessions.llmTrace.fold.payload',
    )
    assert.ok(payloadFold)
    assert.equal(payloadFold.text.includes(SYSTEM), false)
    assert.doesNotMatch(payloadFold.text, /"prefix"\s*:/)
    assert.match(payloadFold.text, /"turn": 7/)

    const response = formatLlmTraceCall({
      seq: 36,
      at: 2,
      kind: 'llm_response',
      payload: { turn: 7, toolCount: 1, finishReason: 'tool_calls' },
    })
    assert.equal(
      llmTraceVisibleLine(response),
      'llm_response · turn 7 · tool_calls · tools 1',
    )
    assert.equal(
      response.folds.some(
        (fold) => fold.labelKey === 'settings.sessions.llmTrace.fold.messages',
      ),
      false,
    )
  })

  it('folds write/edit wire arguments without dumping them into the headline', () => {
    const view = formatLlmTraceCall({
      seq: 9,
      at: 3,
      kind: 'tool_result',
      payload: {
        name: 'write_file',
        isError: true,
        turn: 4,
        args: { keys: [] },
        wireArguments: '{"path":"index.html"}',
      },
    })
    assert.equal(llmTraceVisibleLine(view).includes('{"path":"index.html"}'), false)
    assert.match(llmTraceVisibleLine(view), /write_file/)
    assert.match(llmTraceVisibleLine(view), /turn 4/)
    const wire = view.folds.find(
      (fold) => fold.labelKey === 'settings.sessions.llmTrace.fold.wire',
    )
    assert.ok(wire)
    assert.equal(wire.text, '{"path":"index.html"}')
    assert.equal(wire.defaultOpen, false)
  })

  it('folds HTTP argument pieces above the assembled string', () => {
    const view = formatLlmTraceCall({
      seq: 10,
      at: 4,
      kind: 'tool_result',
      payload: {
        name: 'edit_file',
        isError: true,
        turn: 5,
        wireArguments: '{"path":"tests/ui.js"}',
        httpArgPieces: [
          { kind: 'string', text: '{"path":"tests/ui.js"}' },
          { kind: 'object', text: '{"path":"tests/ui.js","old_string":"a"}' },
        ],
      },
    })
    const wire = view.folds.find(
      (fold) => fold.labelKey === 'settings.sessions.llmTrace.fold.wire',
    )
    assert.ok(wire)
    assert.match(wire.text, /1\. string \{"path":"tests\/ui\.js"\}/)
    assert.match(wire.text, /2\. object .*old_string/)
    assert.match(wire.text, /\n\n\{"path":"tests\/ui\.js"\}/)
    assert.equal(llmTraceVisibleLine(view).includes('old_string'), false)
  })

  it('folds HTTP argument pieces on successful write/edit', () => {
    const view = formatLlmTraceCall({
      seq: 11,
      at: 5,
      kind: 'tool_result',
      payload: {
        name: 'edit_file',
        isError: false,
        turn: 6,
        wireArguments: '{"path":"main.js","old_string":"a","new_string":"b"}',
        httpArgPieces: [
          { kind: 'string', text: '{"path":"main.js","old_string":"a","new_string":"b"}' },
        ],
      },
    })
    const wire = view.folds.find(
      (fold) => fold.labelKey === 'settings.sessions.llmTrace.fold.wire',
    )
    assert.ok(wire)
    assert.match(wire.text, /1\. string .*old_string/)
    assert.match(wire.text, /"new_string":"b"/)
    assert.equal(llmTraceVisibleLine(view).includes('old_string'), false)
  })

  it('clips prefix to role and length instead of the system prompt body', () => {
    const text = formatLlmTracePrefix([{ role: 'system', content: SYSTEM }])
    assert.equal(text.includes(SYSTEM), false)
    assert.match(text, /system · \d+/)
  })

  it('keeps short user lines readable in the folded message list', () => {
    assert.equal(
      formatLlmTraceMessages([{ role: 'user', content: '做一个计数器' }]),
      '1. user · 做一个计数器',
    )
  })
})
