import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  anthropicMessagesUrl,
  anthropicResponseToOpenAiChat,
  openaiChatBodyToAnthropic,
  postAnthropicMessages,
} from '../web/wire.ts'

describe('anthropicMessagesUrl', () => {
  it('appends /v1/messages to host root', () => {
    assert.equal(
      anthropicMessagesUrl('https://api.anthropic.com'),
      'https://api.anthropic.com/v1/messages',
    )
  })

  it('appends /messages when base already ends with /v1', () => {
    assert.equal(
      anthropicMessagesUrl('https://api.anthropic.com/v1'),
      'https://api.anthropic.com/v1/messages',
    )
  })

  it('keeps full messages path', () => {
    assert.equal(
      anthropicMessagesUrl('https://gw.example/v1/messages'),
      'https://gw.example/v1/messages',
    )
  })
})

describe('openaiChatBodyToAnthropic', () => {
  it('lifts system messages and keeps user text', () => {
    const out = openaiChatBodyToAnthropic({
      model: 'claude-sonnet-5-5',
      max_tokens: 128,
      messages: [
        { role: 'system', content: 'be brief' },
        { role: 'user', content: 'hi' },
      ],
    })
    assert.equal(out.system, 'be brief')
    assert.equal(out.max_tokens, 128)
    assert.deepEqual(out.messages, [{ role: 'user', content: 'hi' }])
    assert.equal(out.stream, undefined)
  })

  it('maps tools and tool_calls / tool results', () => {
    const out = openaiChatBodyToAnthropic({
      model: 'claude-sonnet-5-5',
      messages: [
        { role: 'user', content: 'run' },
        {
          role: 'assistant',
          content: null,
          tool_calls: [
            {
              id: 'call_1',
              type: 'function',
              function: { name: 'write_file', arguments: '{"path":"a.js"}' },
            },
          ],
        },
        {
          role: 'tool',
          tool_call_id: 'call_1',
          content: 'ok',
        },
      ],
      tools: [
        {
          type: 'function',
          function: {
            name: 'write_file',
            description: 'write',
            parameters: { type: 'object', properties: { path: { type: 'string' } } },
          },
        },
      ],
      tool_choice: 'auto',
    })
    assert.ok(Array.isArray(out.tools))
    assert.equal((out.tools as Array<{ name: string }>)[0].name, 'write_file')
    assert.equal(out.tool_choice, 'auto')
    const msgs = out.messages as Array<Record<string, unknown>>
    assert.equal(msgs.length, 3)
    const assistant = msgs[1].content as Array<Record<string, unknown>>
    assert.equal(assistant[0].type, 'tool_use')
    assert.equal(assistant[0].id, 'call_1')
    assert.deepEqual(assistant[0].input, { path: 'a.js' })
    const toolUser = msgs[2].content as Array<Record<string, unknown>>
    assert.equal(toolUser[0].type, 'tool_result')
    assert.equal(toolUser[0].tool_use_id, 'call_1')
  })

  it('does not leave capability / thinking on the wire', () => {
    const out = openaiChatBodyToAnthropic({
      model: 'claude-sonnet-5-5',
      capability: 'text',
      thinking: { type: 'disabled' },
      stream: true,
      messages: [{ role: 'user', content: 'x' }],
    })
    assert.equal(out.capability, undefined)
    assert.equal(out.thinking, undefined)
    assert.equal(out.stream, undefined)
  })
})

describe('anthropicResponseToOpenAiChat', () => {
  it('maps text + usage', () => {
    const out = anthropicResponseToOpenAiChat({
      id: 'msg_1',
      model: 'claude-sonnet-5-5',
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: 'hello' }],
      usage: { input_tokens: 3, output_tokens: 2 },
    })
    assert.equal(
      (out.choices as Array<{ message: { content: string } }>)[0].message.content,
      'hello',
    )
    assert.equal(
      (out.choices as Array<{ finish_reason: string }>)[0].finish_reason,
      'stop',
    )
    assert.deepEqual(out.usage, {
      prompt_tokens: 3,
      completion_tokens: 2,
      total_tokens: 5,
    })
  })

  it('maps tool_use to tool_calls', () => {
    const out = anthropicResponseToOpenAiChat({
      stop_reason: 'tool_use',
      content: [
        {
          type: 'tool_use',
          id: 'tu_1',
          name: 'edit_file',
          input: { path: 'b.ts' },
        },
      ],
    })
    const msg = (out.choices as Array<{ message: Record<string, unknown> }>)[0].message
    const calls = msg.tool_calls as Array<{
      id: string
      function: { name: string; arguments: string }
    }>
    assert.equal(calls[0].id, 'tu_1')
    assert.equal(calls[0].function.name, 'edit_file')
    assert.equal(calls[0].function.arguments, '{"path":"b.ts"}')
    assert.equal(
      (out.choices as Array<{ finish_reason: string }>)[0].finish_reason,
      'tool_calls',
    )
  })
})

describe('postAnthropicMessages', () => {
  it('posts to /v1/messages with x-api-key and returns OpenAI envelope', async () => {
    const calls: Array<{ url: string; headers: Headers; body: string }> = []
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      calls.push({
        url,
        headers: new Headers(init?.headers),
        body: String(init?.body || ''),
      })
      return new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'ok' }],
          stop_reason: 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    const result = await postAnthropicMessages({
      baseUrl: 'https://api.anthropic.com',
      apiKey: 'sk-ant-test',
      body: {
        model: 'claude-sonnet-5-5',
        messages: [{ role: 'user', content: 'ping' }],
      },
      fetchImpl,
    })
    assert.equal(result.status, 200)
    assert.equal(calls[0].url, 'https://api.anthropic.com/v1/messages')
    assert.equal(calls[0].headers.get('x-api-key'), 'sk-ant-test')
    assert.equal(calls[0].headers.get('anthropic-version'), '2023-06-01')
    assert.ok(!calls[0].headers.has('Authorization'))
    const wire = JSON.parse(calls[0].body) as Record<string, unknown>
    assert.equal(wire.stream, undefined)
    assert.ok(Array.isArray(wire.messages))
    const parsed = JSON.parse(result.text) as {
      choices: Array<{ message: { content: string } }>
    }
    assert.equal(parsed.choices[0].message.content, 'ok')
  })

  it('never hits /chat/completions', async () => {
    const urls: string[] = []
    const fetchImpl: typeof fetch = async (input) => {
      urls.push(String(input))
      return new Response('{}', { status: 500 })
    }
    await postAnthropicMessages({
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'k',
      body: { messages: [{ role: 'user', content: 'x' }] },
      fetchImpl,
    })
    assert.equal(urls[0], 'https://api.anthropic.com/v1/messages')
    assert.ok(!urls[0].includes('/chat/completions'))
  })
})
