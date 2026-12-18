import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  AGENT_TOOLS,
  canonicalAgentToolName,
  createWorkspace,
  executeTool,
  toolsForStudioMode,
} from './tools.ts'
import { toolEndNarrative, toolStartNarrative } from './toolNarrative.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

describe('fetch_web_page tool', () => {
  it('is on the light-app tool list for every studio mode', () => {
    const names = AGENT_TOOLS.map((t) => t.function.name)
    assert.ok(names.includes('fetch_web_page'))
    for (const mode of ['app', 'skin', 'scene'] as const) {
      assert.equal(
        toolsForStudioMode(mode).some((t) => t.function.name === 'fetch_web_page'),
        true,
      )
    }
  })

  it('schema only accepts url', () => {
    const tool = AGENT_TOOLS.find((t) => t.function.name === 'fetch_web_page')
    assert.ok(tool)
    const params = tool.function.parameters as {
      properties?: Record<string, unknown>
      additionalProperties?: boolean
    }
    assert.deepEqual(Object.keys(params.properties || {}), ['url'])
    assert.equal('method' in (params.properties || {}), false)
    assert.equal('headers' in (params.properties || {}), false)
    assert.equal('body' in (params.properties || {}), false)
    assert.equal(params.additionalProperties, false)
  })

  it('returns title and text from the injected fetcher', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(
      ws,
      {
        id: '1',
        name: 'fetch_web_page',
        arguments: JSON.stringify({ url: 'https://shop.example/menu' }),
      },
      {
        fetchWebPage: async (url) => ({
          url,
          title: '街边面馆',
          text: '牛肉面 18 元',
        }),
      },
    )
    assert.equal(Boolean(result.isError), false)
    assert.match(result.content, /街边面馆/)
    assert.match(result.content, /牛肉面 18 元/)
  })

  it('rejects a missing url', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '2',
      name: 'fetch_web_page',
      arguments: '{}',
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /url/)
  })

  it('accepts http_get as an alias of fetch_web_page', async () => {
    assert.equal(canonicalAgentToolName('http_get'), 'fetch_web_page')
    assert.equal(canonicalAgentToolName('fetch_url'), 'fetch_web_page')
    assert.equal(canonicalAgentToolName('curl'), 'curl')
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(
      ws,
      {
        id: '4',
        name: 'http_get',
        arguments: JSON.stringify({ url: 'https://example.com/menu.json' }),
      },
      {
        fetchWebPage: async (url) => ({
          url,
          title: '',
          text: '{\n  "menu": [\n    {\n      "name": "beef"\n    }\n  ],\n  "note": "a <b> tag"\n}',
        }),
      },
    )
    assert.equal(Boolean(result.isError), false)
    assert.match(result.content, /beef/)
    assert.match(result.content, /<b>/)
  })

  it('surfaces a blocked-url failure', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(
      ws,
      {
        id: '3',
        name: 'fetch_web_page',
        arguments: JSON.stringify({ url: 'http://127.0.0.1/' }),
      },
      {
        fetchWebPage: async () => {
          throw Object.assign(new Error('不能读取这个地址'), {
            code: 'blocked_url',
          })
        },
      },
    )
    assert.equal(result.isError, true)
    assert.match(result.content, /该地址不支持读取/)
  })

  it('uses a short narrative', () => {
    assert.equal(toolStartNarrative('fetch_web_page'), '正在读取链接…')
    assert.equal(toolEndNarrative('fetch_web_page', ''), '已读取链接')
  })
})
