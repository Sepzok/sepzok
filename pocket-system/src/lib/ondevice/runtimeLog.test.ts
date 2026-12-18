import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  appendOnDeviceRuntimeLog,
  clearOnDeviceRuntimeJsLogs,
  filterOnDeviceRuntimeLogs,
  formatOnDeviceRuntimeLogLine,
  formatOnDeviceRuntimeLogText,
  logOnDeviceLlmRpc,
  mergeOnDeviceRuntimeLogs,
  parseOnDeviceRuntimeLogs,
  snapshotOnDeviceRuntimeJsLogs,
} from './runtimeLog.ts'

describe('on-device runtime log parse', () => {
  beforeEach(() => {
    clearOnDeviceRuntimeJsLogs()
  })

  it('drops malformed rows and keeps lifecycle lines', () => {
    const entries = parseOnDeviceRuntimeLogs([
      null,
      { ts: 1_700_000_000_000, kind: 'llm', level: 'i', message: 'load start id=qwen35-08b' },
      { ts: 'x', kind: '', level: '', message: '   ' },
      { ts: 1_700_000_000_500, kind: 'asr', level: 'e', message: 'run timeout' },
    ])
    assert.equal(entries.length, 2)
    assert.equal(entries[0]?.kind, 'llm')
    assert.equal(entries[1]?.level, 'e')
  })

  it('filters by kind and formats copy text', () => {
    setLocaleForTests('zh-CN')
    const entries = parseOnDeviceRuntimeLogs([
      { ts: Date.UTC(2026, 0, 1, 6, 7, 8), kind: 'llm', level: 'i', message: 'load ok' },
      { ts: Date.UTC(2026, 0, 1, 6, 7, 9), kind: 'asr', level: 'w', message: 'unload skipped' },
    ])
    const llmOnly = filterOnDeviceRuntimeLogs(entries, ['llm'])
    assert.equal(llmOnly.length, 1)
    assert.match(formatOnDeviceRuntimeLogLine(llmOnly[0]!), /信息 llm load ok/)
    assert.match(formatOnDeviceRuntimeLogText(entries), /警告 asr unload skipped/)
    setLocaleForTests('en')
    assert.match(formatOnDeviceRuntimeLogLine(llmOnly[0]!), /Info llm load ok/)
  })

  it('keeps JS session lines so settings tests show without native recentLogs', () => {
    appendOnDeviceRuntimeLog({ kind: 'llm', message: 'vision test start id=qwen35-2b' })
    appendOnDeviceRuntimeLog({
      kind: 'llm',
      level: 'e',
      message: 'chatAsync fail vision_engine_missing',
    })
    const snap = snapshotOnDeviceRuntimeJsLogs()
    assert.equal(snap.length, 2)
    assert.match(snap[0]!.message, /vision test start/)
    assert.equal(snap[1]!.level, 'e')
  })

  it('merges native and JS lines without dropping the JS test row', () => {
    const merged = mergeOnDeviceRuntimeLogs(
      [{ ts: 10, kind: 'llm', level: 'i', message: 'load ok id=qwen35-2b' }],
      [{ ts: 20, kind: 'llm', level: 'i', message: 'vision test start id=qwen35-2b' }],
    )
    assert.equal(merged.length, 2)
    assert.equal(merged[1]?.message, 'vision test start id=qwen35-2b')
  })

  it('logs llm RPC chat with image count', () => {
    logOnDeviceLlmRpc(
      'chatAsync',
      {
        modelId: 'qwen35-2b',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } },
              { type: 'text', text: '图里有什么' },
            ],
          },
        ],
      },
      { ok: true, status: 200, body: {} },
      Date.now() - 12,
    )
    const last = snapshotOnDeviceRuntimeJsLogs().at(-1)
    assert.match(last?.message || '', /chatAsync ok .*id=qwen35-2b images=1/)
  })
})
