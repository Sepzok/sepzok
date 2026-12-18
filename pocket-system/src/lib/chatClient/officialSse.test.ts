import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createOfficialSseAssembler,
  isOfficialSseIdleAbort,
  mergeToolArguments,
  readOfficialLlmSse,
} from './officialSse.ts'

describe('createOfficialSseAssembler', () => {
  it('merges tool_calls by index and incremental arguments', () => {
    const a = createOfficialSseAssembler()
    a.ingestDataJson({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'call_1',
                function: { name: 'write_file', arguments: '{"path":' },
              },
            ],
          },
        },
      ],
    })
    a.ingestDataJson({
      choices: [
        {
          delta: {
            tool_calls: [
              { index: 0, function: { arguments: '"app.html"}' } },
            ],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })
    const out = a.finish() as {
      choices: Array<{
        message: {
          tool_calls: Array<{ id: string; function: { name: string; arguments: string } }>
        }
        finish_reason: string
      }>
    }
    assert.equal(out.choices[0].finish_reason, 'tool_calls')
    assert.equal(out.choices[0].message.tool_calls[0].id, 'call_1')
    assert.equal(out.choices[0].message.tool_calls[0].function.name, 'write_file')
    assert.equal(
      out.choices[0].message.tool_calls[0].function.arguments,
      '{"path":"app.html"}',
    )
  })

  it('accumulates thinking and content and notifies hooks', () => {
    const thinking: string[] = []
    const content: string[] = []
    const a = createOfficialSseAssembler({
      onThinking: (t) => thinking.push(t),
      onContent: (t) => content.push(t),
    })
    a.ingestSseChunk(
      'data: {"choices":[{"delta":{"reasoning_content":"先"}}]}\n',
    )
    a.ingestSseChunk(
      'data: {"choices":[{"delta":{"reasoning_content":"想","content":"好"}}]}\n',
    )
    a.ingestSseChunk('data: [DONE]\n')
    const out = a.finish() as {
      choices: Array<{ message: { content: string; reasoning_content: string } }>
    }
    assert.equal(out.choices[0].message.reasoning_content, '先想')
    assert.equal(out.choices[0].message.content, '好')
    assert.deepEqual(thinking, ['先', '先想'])
    assert.deepEqual(content, ['好'])
  })

  it('does not stringify JSON-null content from DeepSeek thinking chunks', () => {
    const thinking: string[] = []
    const content: string[] = []
    const a = createOfficialSseAssembler({
      onThinking: (t) => thinking.push(t),
      onContent: (t) => content.push(t),
    })
    a.ingestSseChunk(
      'data: {"choices":[{"delta":{"content":null,"reasoning_content":"先"}}]}\n',
    )
    a.ingestSseChunk(
      'data: {"choices":[{"delta":{"content":null,"reasoning_content":"想"}}]}\n',
    )
    a.ingestSseChunk(
      'data: {"choices":[{"delta":{"content":"好","reasoning_content":null},"finish_reason":"stop"}]}\n',
    )
    const out = a.finish() as {
      choices: Array<{ message: { content: string | null; reasoning_content: string } }>
    }
    assert.equal(out.choices[0].message.reasoning_content, '先想')
    assert.equal(out.choices[0].message.content, '好')
    assert.equal(String(out.choices[0].message.content).includes('null'), false)
    assert.deepEqual(thinking, ['先', '先想'])
    assert.deepEqual(content, ['好'])
  })

  it('falls back to a buffered JSON body when the stream is not SSE', async () => {
    const json = JSON.stringify({
      choices: [
        {
          message: { role: 'assistant', content: 'ok', tool_calls: [] },
          finish_reason: 'stop',
        },
      ],
    })
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(json))
        controller.close()
      },
    })
    const text = await readOfficialLlmSse(body)
    const parsed = JSON.parse(text) as {
      choices: Array<{ message: { content: string } }>
    }
    assert.equal(parsed.choices[0].message.content, 'ok')
  })

  it('keeps object arguments from a complete message chunk', () => {
    const a = createOfficialSseAssembler()
    a.ingestDataJson({
      choices: [
        {
          message: {
            tool_calls: [
              {
                id: 'c1',
                function: {
                  name: 'write_file',
                  arguments: { path: 'index.html', contents: '<p>hi</p>' },
                },
              },
            ],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })
    const out = a.finish() as {
      choices: Array<{
        message: { tool_calls: Array<{ function: { name: string; arguments: string } }> }
      }>
    }
    assert.equal(out.choices[0].message.tool_calls[0].function.name, 'write_file')
    assert.equal(
      out.choices[0].message.tool_calls[0].function.arguments,
      JSON.stringify({ path: 'index.html', contents: '<p>hi</p>' }),
    )
  })

  it('does not append object arguments on top of incremental strings', () => {
    const a = createOfficialSseAssembler()
    a.ingestDataJson({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'c1',
                function: { name: 'write_file', arguments: '{"path":"app.html"}' },
              },
            ],
          },
        },
      ],
    })
    a.ingestDataJson({
      choices: [
        {
          message: {
            tool_calls: [
              {
                index: 0,
                function: {
                  name: 'write_file',
                  arguments: { path: 'index.html', contents: '<p>dup</p>' },
                },
              },
            ],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })
    const out = a.finish() as {
      choices: Array<{
        message: {
          tool_calls: Array<{
            function: { arguments: string }
            httpArgPieces?: Array<{ kind: string; text: string }>
          }>
        }
      }>
    }
    assert.equal(
      out.choices[0].message.tool_calls[0].function.arguments,
      '{"path":"app.html"}',
    )
    assert.deepEqual(out.choices[0].message.tool_calls[0].httpArgPieces, [
      { kind: 'string', text: '{"path":"app.html"}' },
      { kind: 'object', text: '{"path":"index.html","contents":"<p>dup</p>"}' },
    ])
  })

  it('lifts legacy function_call deltas', () => {
    const a = createOfficialSseAssembler()
    a.ingestDataJson({
      choices: [
        {
          delta: { function_call: { name: 'list_files', arguments: '{"p":1}' } },
          finish_reason: 'function_call',
        },
      ],
    })
    const out = a.finish() as {
      choices: Array<{
        message: { tool_calls: Array<{ function: { name: string; arguments: string } }> }
      }>
    }
    assert.equal(out.choices[0].message.tool_calls[0].function.name, 'list_files')
    assert.equal(out.choices[0].message.tool_calls[0].function.arguments, '{"p":1}')
  })

  it('keeps concatenating delta strings after a parsable JSON prefix', () => {
    const a = createOfficialSseAssembler()
    a.ingestDataJson({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'c1',
                function: { name: 'write_file', arguments: '{"path":"a.js"}' },
              },
            ],
          },
        },
      ],
    })
    a.ingestDataJson({
      choices: [
        {
          delta: {
            tool_calls: [{ index: 0, function: { arguments: ',"contents":"x"}' } }],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })
    const out = a.finish() as {
      choices: Array<{
        message: { tool_calls: Array<{ function: { arguments: string } }> }
      }>
    }
    assert.equal(
      out.choices[0].message.tool_calls[0].function.arguments,
      '{"path":"a.js"},"contents":"x"}',
    )
  })

  it('replaces a delta path snapshot with a same-path write_file message object', () => {
    const a = createOfficialSseAssembler()
    a.ingestDataJson({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'c1',
                function: { name: 'write_file', arguments: '{"path":"app.html"}' },
              },
            ],
          },
        },
      ],
    })
    a.ingestDataJson({
      choices: [
        {
          message: {
            tool_calls: [
              {
                index: 0,
                function: {
                  name: 'write_file',
                  arguments: { path: 'app.html', contents: '<p>ok</p>' },
                },
              },
            ],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })
    const out = a.finish() as {
      choices: Array<{
        message: { tool_calls: Array<{ function: { arguments: string } }> }
      }>
    }
    const args = JSON.parse(out.choices[0].message.tool_calls[0].function.arguments) as {
      path: string
      contents: string
    }
    assert.equal(args.path, 'app.html')
    assert.equal(args.contents, '<p>ok</p>')
    assert.equal(
      out.choices[0].message.tool_calls[0].function.arguments.includes('}{'),
      false,
    )
  })

  it('replaces a delta path snapshot with a same-path edit_file message object', () => {
    const a = createOfficialSseAssembler()
    a.ingestDataJson({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'c1',
                function: { name: 'edit_file', arguments: '{"path":"app.html"}' },
              },
            ],
          },
        },
      ],
    })
    a.ingestDataJson({
      choices: [
        {
          message: {
            tool_calls: [
              {
                index: 0,
                function: {
                  name: 'edit_file',
                  arguments: {
                    path: 'app.html',
                    old_string: 'a',
                    new_string: 'b',
                  },
                },
              },
            ],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })
    const out = a.finish() as {
      choices: Array<{
        message: { tool_calls: Array<{ function: { arguments: string } }> }
      }>
    }
    const args = JSON.parse(out.choices[0].message.tool_calls[0].function.arguments) as {
      path: string
      old_string: string
      new_string: string
    }
    assert.equal(args.path, 'app.html')
    assert.equal(args.old_string, 'a')
    assert.equal(args.new_string, 'b')
  })

  it('treats a finish-message JSON string as a snapshot, not a concat', () => {
    const a = createOfficialSseAssembler()
    a.ingestDataJson({
      choices: [
        {
          delta: {
            tool_calls: [
              {
                index: 0,
                id: 'c1',
                function: { name: 'write_file', arguments: '{"path":"app.html"}' },
              },
            ],
          },
        },
      ],
    })
    a.ingestDataJson({
      choices: [
        {
          message: {
            tool_calls: [
              {
                index: 0,
                function: {
                  name: 'write_file',
                  arguments: '{"path":"app.html","contents":"<p>ok</p>"}',
                },
              },
            ],
          },
          finish_reason: 'tool_calls',
        },
      ],
    })
    const out = a.finish() as {
      choices: Array<{
        message: { tool_calls: Array<{ function: { arguments: string } }> }
      }>
    }
    const assembled = out.choices[0].message.tool_calls[0].function.arguments
    assert.equal(assembled.includes('}{'), false)
    const args = JSON.parse(assembled) as { path: string; contents: string }
    assert.equal(args.path, 'app.html')
    assert.equal(args.contents, '<p>ok</p>')
  })
})

describe('mergeToolArguments', () => {
  it('concatenates delta strings and never glues a snapshot string', () => {
    assert.equal(
      mergeToolArguments('{"path":', '"a.js"}', 'delta'),
      '{"path":"a.js"}',
    )
    assert.equal(
      mergeToolArguments('{"path":"a.js"}', '{"path":"a.js","contents":"x"}', 'snapshot'),
      JSON.stringify({ path: 'a.js', contents: 'x' }),
    )
    assert.equal(
      mergeToolArguments('{"path":"app.html"}', '{"path":"app.html"}{"extra":1}', 'snapshot'),
      '{"path":"app.html"}',
    )
  })
})

describe('isOfficialSseIdleAbort', () => {
  it('marks first-byte idle so callers treat it as timeout, not user abort', async () => {
    const body = new ReadableStream<Uint8Array>({
      start() {},
    })
    let caught: unknown
    try {
      await readOfficialLlmSse(body, { firstByteMs: 40, chunkIdleMs: 40 })
    } catch (err) {
      caught = err
    }
    assert.equal(isOfficialSseIdleAbort(caught), true)
    assert.equal(isOfficialSseIdleAbort(new DOMException('Aborted', 'AbortError')), false)
    assert.equal(isOfficialSseIdleAbort(new Error('Failed to fetch')), false)
  })
})
