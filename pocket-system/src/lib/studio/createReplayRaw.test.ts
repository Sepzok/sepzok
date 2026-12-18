import { test } from 'node:test'
import assert from 'node:assert/strict'
import { completionToOpenAi } from './createReplayLoopDoc.ts'
import { lastUserContent, pickCreateReplayToolPhase } from './createReplayPhases.ts'

function argumentsOf(completion: Parameters<typeof completionToOpenAi>[0]): string {
  const out = completionToOpenAi(completion, 1)
  return out.choices[0].message.tool_calls[0].function.arguments
}

test('a recorded invalid-JSON write replays its exact arguments text, not an empty path', () => {
  const cut = '{"path":"main.js","contents":"const a = 1\n// cut off'
  const args = argumentsOf({
    tools: [{ name: 'write_file', path: 'main.js', contents: '', arguments: {}, raw: cut }],
  })
  assert.equal(args, cut)
})

test('a recorded length finish replays as length, so the host asks the model to continue', () => {
  const out = completionToOpenAi({ tools: [], finishReason: 'length' }, 1)
  assert.equal(out.choices[0].finish_reason, 'length')
  const legacy = completionToOpenAi({ tools: [] }, 2)
  assert.equal(legacy.choices[0].finish_reason, 'tool_calls')
})

test('a recorded well-formed write still serializes from path and contents', () => {
  const args = argumentsOf({
    tools: [{ name: 'write_file', path: 'main.js', contents: 'x', arguments: { path: 'main.js', contents: 'x' } }],
  })
  assert.deepEqual(JSON.parse(args), { path: 'main.js', contents: 'x' })
})

test('a recorded write_file with append:true preserves append in OpenAI arguments', () => {
  const args = argumentsOf({
    tools: [
      {
        name: 'write_file',
        path: 'main.js',
        contents: '\nconsole.log(2)',
        arguments: { path: 'main.js', contents: '\nconsole.log(2)', append: true },
      },
    ],
  })
  assert.deepEqual(JSON.parse(args), {
    path: 'main.js',
    contents: '\nconsole.log(2)',
    append: true,
  })
})

test('mid-run loop continuation user nudges keep replay locked to the current run phase', () => {
  const messages = [
    { role: 'system', content: 'sys' },
    { role: 'user', content: '做一个记花销：能分类记账。' },
    { role: 'assistant', content: '计划已写好。' },
    {
      role: 'user',
      content: '请按这些意见改：加一个咖啡分类。\n\n【工作区提示】\n文件：index.html',
    },
    { role: 'assistant', content: '' },
    {
      role: 'user',
      content: '上一轮输出因过长被截断，未能形成完整工具调用。请继续。',
    },
  ]
  const picked = lastUserContent(messages)
  assert.equal(pickCreateReplayToolPhase(picked), 'layoutIterate')
})
