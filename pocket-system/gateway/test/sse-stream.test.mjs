import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  consumeJsonSseBuffer,
  consumeOpenAiSseBuffer,
  parseOpenAiSseDataLine,
} from '../lib/sse.mjs'
import { assertStreamable } from '../lib/stream.mjs'

describe('parseOpenAiSseDataLine', () => {
  it('extracts delta content', () => {
    const line =
      'data: {"choices":[{"delta":{"content":"你好"}}]}'
    assert.deepEqual(parseOpenAiSseDataLine(line), { text: '你好' })
  })

  it('recognizes [DONE]', () => {
    assert.deepEqual(parseOpenAiSseDataLine('data: [DONE]'), { done: true })
  })

  it('ignores empty / role-only deltas', () => {
    assert.equal(
      parseOpenAiSseDataLine('data: {"choices":[{"delta":{"role":"assistant"}}]}'),
      null,
    )
  })
})

describe('consumeOpenAiSseBuffer', () => {
  it('handles chunked lines across buffers', () => {
    const a = consumeOpenAiSseBuffer(
      '',
      'data: {"choices":[{"delta":{"content":"Hel"}}]}\n',
    )
    assert.deepEqual(a.deltas, ['Hel'])
    const b = consumeOpenAiSseBuffer(
      a.buffer,
      'data: {"choices":[{"delta":{"content":"lo"}}]}\ndata: [DONE]\n',
    )
    assert.deepEqual(b.deltas, ['lo'])
    assert.equal(b.done, true)
  })
})

describe('consumeJsonSseBuffer', () => {
  it('emits raw JSON data lines (not OpenAI delta)', () => {
    const a = consumeJsonSseBuffer(
      '',
      'data: {"type":"partial","text":"你"}\n\n',
    )
    assert.deepEqual(a.deltas, ['{"type":"partial","text":"你"}'])
    const b = consumeJsonSseBuffer(
      a.buffer,
      'data: {"type":"final","text":"你好"}\ndata: [DONE]\n',
    )
    assert.deepEqual(b.deltas, ['{"type":"final","text":"你好"}'])
    assert.equal(b.done, true)
  })
})

describe('assertStreamable', () => {
  it('allows sepzok-llm chat_completions', () => {
    assert.doesNotThrow(() =>
      assertStreamable(
        { id: 'sepzok-llm', provider: 'openai_compat', type: 'http' },
        { name: 'chat_completions', invokeStyle: 'openai_chat' },
      ),
    )
  })

  it('allows sepzok-speech speech_recognize', () => {
    assert.doesNotThrow(() =>
      assertStreamable(
        { id: 'sepzok-speech', provider: 'zaoget_speech', type: 'http' },
        { name: 'speech_recognize', invokeStyle: 'json_body' },
      ),
    )
  })

  it('rejects unknown invoke style for streaming', () => {
    assert.throws(
      () =>
        assertStreamable(
          { id: 'demo-http', provider: 'http', type: 'http' },
          { name: 'get_ip', invokeStyle: 'unknown_style' },
        ),
      /流式仅支持/,
    )
  })
})
