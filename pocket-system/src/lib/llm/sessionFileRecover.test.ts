import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { HarnessChatSession } from '../harness/types.ts'
import type { PocketApp } from '../../types.ts'
import {
  extractFilesFromInspectorMessages,
  extractFilesFromSessionSources,
  parseInspectorToolDetail,
} from './sessionFileRecover.ts'

function writeDetail(
  path: string,
  content: string,
  extra: { append?: boolean; clipped?: boolean; en?: boolean } = {},
): string {
  const args = JSON.stringify({
    path,
    content,
    ...(extra.append ? { append: true } : {}),
  })
  const head = extra.en
    ? `Tool write_file\nArgs ${args}\nResult\nok`
    : `工具 write_file\n参数 ${args}\n结果\n已创建 ${path}`
  return extra.clipped ? `${head}…` : head
}

describe('parseInspectorToolDetail', () => {
  it('reads Chinese and English write_file dumps', () => {
    const zh = parseInspectorToolDetail(writeDetail('index.html', '<p>a</p>'))
    assert.equal(zh?.name, 'write_file')
    assert.equal(zh?.args.path, 'index.html')
    assert.equal(zh?.args.content, '<p>a</p>')
    assert.equal(zh?.isError, false)
    const en = parseInspectorToolDetail(
      writeDetail('main.js', 'ok', { en: true }),
    )
    assert.equal(en?.name, 'write_file')
    assert.equal(en?.args.content, 'ok')
  })

  it('marks clipped dumps so they are not applied', () => {
    const parsed = parseInspectorToolDetail(
      writeDetail('index.html', '<p>cut', { clipped: true }),
    )
    assert.equal(parsed?.clipped, true)
  })
})

describe('extractFilesFromInspectorMessages', () => {
  it('replays write, append, edit, and delete in order', () => {
    const files = extractFilesFromInspectorMessages([
      {
        role: 'assistant',
        kind: 'tool',
        content: '写入',
        createdAt: 1,
        detail: writeDetail('index.html', '<p>one</p>'),
      },
      {
        role: 'assistant',
        kind: 'tool',
        content: '追加',
        createdAt: 2,
        detail: writeDetail('index.html', '<p>two</p>', { append: true }),
      },
      {
        role: 'assistant',
        kind: 'tool',
        content: '改',
        createdAt: 3,
        detail:
          '工具 edit_file\n参数 {"path":"index.html","old_text":"one","new_text":"1"}\n结果\n已替换',
      },
      {
        role: 'assistant',
        kind: 'tool',
        content: '删',
        createdAt: 4,
        detail: '工具 delete_file\n参数 {"path":"gone.js"}\n结果\n已删除',
      },
      {
        role: 'assistant',
        kind: 'tool',
        content: '写入',
        createdAt: 5,
        detail: writeDetail('gone.js', 'x'),
      },
      {
        role: 'assistant',
        kind: 'tool',
        content: '删',
        createdAt: 6,
        detail: '工具 delete_file\n参数 {"path":"gone.js"}\n结果\n已删除',
      },
    ])
    assert.equal(files['index.html'], '<p>1</p><p>two</p>')
    assert.equal(files['gone.js'], undefined)
  })

  it('skips errors and clipped write_file dumps', () => {
    const files = extractFilesFromInspectorMessages([
      {
        role: 'assistant',
        kind: 'tool',
        content: '失败',
        error: true,
        detail: writeDetail('index.html', '<p>bad</p>'),
      },
      {
        role: 'assistant',
        kind: 'tool',
        content: '截断',
        detail: writeDetail('index.html', '<p>cut', { clipped: true }),
      },
      {
        role: 'assistant',
        kind: 'tool',
        content: '写入',
        detail: writeDetail('ok.js', 'kept'),
      },
    ])
    assert.deepEqual(files, { 'ok.js': 'kept' })
  })
})

describe('extractFilesFromSessionSources', () => {
  it('reads harness archives and live Studio messages for one app', () => {
    const session: HarnessChatSession = {
      id: 's1',
      source: 'studio',
      appId: 'app-1',
      title: '改应用',
      messages: [],
      status: 'completed',
      createdAt: 1,
      updatedAt: 2,
      analyzedThrough: 0,
      inspectorMessages: [
        {
          role: 'assistant',
          kind: 'tool',
          content: '写入',
          createdAt: 1,
          detail: writeDetail('index.html', '<h1>hi</h1>'),
        },
      ],
    }
    const live = {
      id: 'app-1',
      name: '待办',
      files: {},
      messages: [
        {
          id: 'm1',
          role: 'assistant' as const,
          content: '写入',
          kind: 'tool' as const,
          createdAt: 2,
          detail: writeDetail('styles.css', 'body{}'),
        },
      ],
    } as PocketApp
    const files = extractFilesFromSessionSources({
      appId: 'app-1',
      live,
      sessions: [
        session,
        { ...session, id: 's2', appId: 'other' },
      ],
    })
    assert.equal(files['index.html'], '<h1>hi</h1>')
    assert.equal(files['styles.css'], 'body{}')
  })
})
