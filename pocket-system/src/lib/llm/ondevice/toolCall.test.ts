import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  compactToolsFromBody,
  insertToolsBeforeLastUser,
  onDeviceChatResponseJson,
  parseMinicpmXmlToolCalls,
  parseOnDeviceToolCalls,
  resolveOnDeviceToolsPrompt,
  toolsPromptBlock,
} from './toolCall.ts'

describe('on-device tool call prompt/parse', () => {
  it('compacts OpenAI tool rows and inserts before last user', () => {
    const tools = compactToolsFromBody([
      {
        type: 'function',
        function: { name: 'write_file', description: 'Write a file' },
      },
    ])
    assert.deepEqual(tools, [{ name: 'write_file', description: 'Write a file' }])
    const block = toolsPromptBlock(tools)
    assert.match(block, /write_file/)
    assert.match(block, /\{"name":"list_files"/)
    assert.equal(/\nname\n/.test(block), false)
    const msgs = insertToolsBeforeLastUser(
      [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'make a todo' },
      ],
      block,
    )
    assert.equal(msgs[0]?.content, 'sys')
    assert.match(String(msgs[1]?.content), /make a todo/)
    assert.match(String(msgs[1]?.content), /write_file/)
  })

  it('parses Qwen fence tool calls and JSON tool calls', () => {
    const fence = parseOnDeviceToolCalls(
      '<tool_call>\nwrite_file\n```json\n{"path":"index.html"}\n```\n</tool_call>',
    )
    assert.equal(fence.length, 1)
    assert.equal(fence[0]?.function.name, 'write_file')
    assert.match(fence[0]!.function.arguments, /index\.html/)

    const json = parseOnDeviceToolCalls(
      '<tool_call>{"name":"finish","arguments":{"summary":"ok"}}</tool_call>',
    )
    assert.equal(json[0]?.function.name, 'finish')
    assert.match(json[0]!.function.arguments, /ok/)
    assert.deepEqual(parseOnDeviceToolCalls('just text'), [])

    const fenceArgNamed = parseOnDeviceToolCalls(
      '<tool_call>\nset_meta\n```json\n{"name":"poster"}\n```\n</tool_call>',
    )
    assert.equal(fenceArgNamed[0]?.function.name, 'set_meta')
    assert.match(fenceArgNamed[0]!.function.arguments, /poster/)
  })

  it('recovers Qwen 4B JSON-fragment and placeholder-name calls', () => {
    const fragment = parseOnDeviceToolCalls(
      '<tool_call> "name": "read_file" </tool_call>',
    )
    assert.equal(fragment[0]?.function.name, 'read_file')
    assert.equal(fragment[0]?.function.arguments, '{}')

    const bareKey = parseOnDeviceToolCalls(
      '<tool_call>name: "read_file"</tool_call>',
    )
    assert.equal(bareKey[0]?.function.name, 'read_file')

    const withArgs = parseOnDeviceToolCalls(
      '<tool_call>"name":"read_file","arguments":{"path":"index.html"}</tool_call>',
    )
    assert.equal(withArgs[0]?.function.name, 'read_file')
    assert.match(withArgs[0]!.function.arguments, /index\.html/)

    const copiedPlaceholder = parseOnDeviceToolCalls(
      '<tool_call>\nname\n```json\n{"arg":"..."}\n```\n</tool_call>',
    )
    assert.deepEqual(copiedPlaceholder, [])

    const placeholderThenReal = parseOnDeviceToolCalls(
      '<tool_call>\nname\n```json\n{"name":"read_file","path":"."}\n```\n</tool_call>',
    )
    assert.equal(placeholderThenReal[0]?.function.name, 'read_file')
    assert.match(placeholderThenReal[0]!.function.arguments, /"path":"\."/)
  })

  it('parses MiniCPM XML write_file with CDATA HTML', () => {
    const html = '<!doctype html><html><body>Hi</body></html>'
    const src = `<function name="write_file"><param name="path">index.html</param><param name="content"><![CDATA[${html}]]></param></function>`
    const xml = parseMinicpmXmlToolCalls(src)
    assert.equal(xml.length, 1)
    assert.equal(xml[0]?.function.name, 'write_file')
    const args = JSON.parse(xml[0]!.function.arguments) as { path: string; content: string }
    assert.equal(args.path, 'index.html')
    assert.equal(args.content, html)
    const lifted = parseOnDeviceToolCalls(`<think>plan</think>\n${src}`)
    assert.equal(lifted[0]?.function.name, 'write_file')
    assert.deepEqual(parseOnDeviceToolCalls('<tool_call>{"name":"finish","arguments":{"summary":"ok"}}</tool_call>')[0]?.function.name, 'finish')
  })

  it('writes completion tokens and ms without inventing prompt_tokens', () => {
    const raw = onDeviceChatResponseJson('hi', [], {
      completionTokens: 12,
      completionMs: 1500,
    })
    const json = JSON.parse(raw) as {
      usage?: Record<string, unknown>
    }
    assert.deepEqual(json.usage, {
      completion_tokens: 12,
      completion_ms: 1500,
    })
    assert.equal('prompt_tokens' in (json.usage ?? {}), false)
  })

  it('lets page studio override the shared on-device tools prompt', () => {
    const tools = compactToolsFromBody([
      { type: 'function', function: { name: 'write_file' } },
    ])
    assert.match(resolveOnDeviceToolsPrompt({}, tools), /list_files/)
    assert.equal(
      resolveOnDeviceToolsPrompt({ onDeviceToolsPrompt: 'page-only' }, tools),
      'page-only',
    )
    assert.equal(
      resolveOnDeviceToolsPrompt({ onDeviceToolsPrompt: '' }, tools),
      '',
    )
  })
})
