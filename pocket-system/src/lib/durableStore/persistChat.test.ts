import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../../types.ts'
import {
  CHAT_DETAIL_MAX_CHARS,
  decodeChatJsonl,
  encodeChatLines,
  persistableChatMessage,
  summarizeDataUrls,
  writeChatJsonl,
} from './persistChat.ts'
import { DurableTree } from './tree.ts'
import { MemoryVfs } from './memoryVfs.ts'
import { destPathFromAtomicTmp, readText, writeText } from './vfs.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> & Partial<ChatMessage>,
): ChatMessage {
  return { createdAt: 1, ...partial }
}

describe('persistChat', () => {
  it('summarizes data URLs and clips detail without mutating the source', () => {
    const fat = `data:image/png;base64,${'A'.repeat(4_000)}`
    const source = msg({
      id: 't1',
      role: 'assistant',
      kind: 'tool',
      content: '已写入 index.html',
      detail: `工具 write_file\n参数 {"path":"index.html","content":"${fat}"}`,
    })
    const slim = persistableChatMessage(source)
    assert.notEqual(slim, source)
    assert.ok((source.detail || '').includes('A'.repeat(80)))
    assert.ok((slim.detail || '').length <= CHAT_DETAIL_MAX_CHARS)
    assert.match(slim.detail || '', /"path":"index.html"/)
    assert.doesNotMatch(slim.detail || '', /data:image/)
    assert.doesNotMatch(slim.detail || '', /A{80}/)
    assert.equal(summarizeDataUrls('no-url'), 'no-url')
  })

  it('strips write_file contents the same way as content', () => {
    const marker = 'CONTENTS_BODY_UNIQUE'
    const fat = `${marker}${'Q'.repeat(4_000)}`
    const source = msg({
      id: 't-contents',
      role: 'assistant',
      kind: 'tool',
      content: '已写入 styles.css',
      detail: `工具 write_file\n参数 ${JSON.stringify({ path: 'styles.css', contents: fat })}`,
    })
    const slim = persistableChatMessage(source)
    assert.ok((source.detail || '').includes(marker))
    assert.doesNotMatch(slim.detail || '', new RegExp(marker))
    assert.match(slim.detail || '', /"path":"styles.css"/)
  })

  it('putApp writes clipped chat.jsonl and leaves in-memory details intact', async () => {
    const marker = 'PERSIST_CHAT_FAT_DETAIL_MARKER'
    const fat = `${'x'.repeat(2_500)}${marker}${'Z'.repeat(200_000)}`
    const messages = Array.from({ length: 20 }, (_, i) =>
      msg({
        id: `m${i}`,
        role: 'assistant',
        kind: 'tool',
        content: '已写入 index.html',
        detail: `工具 write_file\n参数 {"path":"index.html","content":"${fat}"}`,
        createdAt: i,
      }),
    )
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.putApp({
      id: 'anniv-1',
      name: '纪念日',
      description: '',
      files: { 'index.html': '<p>ok</p>' },
      entry: 'index.html',
      messages,
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    const disk = await readText(vfs, 'apps/anniv-1/chat.jsonl')
    assert.ok(disk)
    assert.doesNotMatch(disk, new RegExp(marker))
    assert.ok(disk.length < 80_000, `chat.jsonl too large: ${disk.length}`)
    for (const line of disk.trim().split('\n')) {
      const row = JSON.parse(line) as ChatMessage
      assert.ok((row.detail || '').length <= CHAT_DETAIL_MAX_CHARS)
    }
    assert.ok(messages[0]?.detail?.includes(marker))
    assert.ok((messages[0]?.detail?.length || 0) > 200_000)
    const cached = await tree.getApp('anniv-1')
    assert.ok((cached?.messages[0]?.detail || '').length <= CHAT_DETAIL_MAX_CHARS)
    assert.doesNotMatch(cached?.messages[0]?.detail || '', new RegExp(marker))
    assert.ok(messages[0]?.detail?.includes(marker))

    const lines = encodeChatLines(messages)
    const joined = `${lines.join('\n')}\n`
    assert.ok(joined.length < 80_000)
    assert.doesNotMatch(joined, new RegExp(marker))
  })

  it('getApp clips a fat chat.jsonl and heals disk without mutating putApp input', async () => {
    const marker = 'GETAPP_FAT_DETAIL_MARKER'
    const fat = `${'x'.repeat(2_500)}${marker}${'Z'.repeat(80_000)}`
    const fatMsg = msg({
      id: 'fat',
      role: 'assistant',
      kind: 'tool',
      content: '已写入 index.html',
      detail: `工具 write_file\n参数 {"path":"index.html","content":"${fat}"}`,
    })
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.putApp({
      id: 'anniv-open',
      name: '纪念日',
      description: '',
      files: { 'index.html': '<p>ok</p>' },
      entry: 'index.html',
      messages: [msg({ id: 'ok', role: 'user', content: '做纪念日' })],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    await writeText(vfs, 'apps/anniv-open/chat.jsonl', `${JSON.stringify(fatMsg)}\n`)
    const opened = await new DurableTree(vfs).getApp('anniv-open')
    assert.ok(opened)
    assert.doesNotMatch(opened.messages[0]?.detail || '', new RegExp(marker))
    assert.ok((opened.messages[0]?.detail || '').length <= CHAT_DETAIL_MAX_CHARS)
    const disk = await readText(vfs, 'apps/anniv-open/chat.jsonl')
    assert.doesNotMatch(disk || '', new RegExp(marker))
    const decoded = decodeChatJsonl(disk)
    assert.equal(decoded.dirty, false)
    assert.ok(fatMsg.detail?.includes(marker))
  })

  it('appends new chat lines without rewriting unchanged files', async () => {
    class CountVfs extends MemoryVfs {
      writes = new Map<string, number>()
      override async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
        const dest = destPathFromAtomicTmp(path) ?? path
        this.writes.set(dest, (this.writes.get(dest) || 0) + 1)
        await super.writeBytes(path, bytes)
      }
    }
    const vfs = new CountVfs()
    const tree = new DurableTree(vfs)
    const base = {
      id: 'multi-1',
      name: '多文件',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      role: 'app' as const,
    }
    await tree.putApp({
      ...base,
      files: { 'a.js': 'aaa', 'b.js': 'bbb' },
      messages: [
        msg({ id: 'm0', role: 'assistant', content: '已写入 a.js', kind: 'tool' }),
      ],
    })
    const firstA = vfs.writes.get('apps/multi-1/files/a.js') || 0
    const firstB = vfs.writes.get('apps/multi-1/files/b.js') || 0
    const firstChat = vfs.writes.get('apps/multi-1/chat.jsonl') || 0
    await tree.putApp({
      ...base,
      updatedAt: 2,
      files: { 'a.js': 'AAA', 'b.js': 'bbb' },
      messages: [
        msg({ id: 'm0', role: 'assistant', content: '已写入 a.js', kind: 'tool' }),
        msg({ id: 'm1', role: 'assistant', content: '已写入 a.js', kind: 'tool' }),
      ],
    })
    assert.ok(
      (vfs.writes.get('apps/multi-1/files/a.js') || 0) > firstA,
      'changed a.js must be written again',
    )
    assert.equal(vfs.writes.get('apps/multi-1/files/b.js'), firstB)
    assert.ok((vfs.writes.get('apps/multi-1/chat.jsonl') || 0) > firstChat)
    assert.equal(await readText(vfs, 'apps/multi-1/files/b.js'), 'bbb')
    const chat = await readText(vfs, 'apps/multi-1/chat.jsonl')
    assert.match(chat || '', /m1/)
  })

  it('putApp never rmrf the files/ tree before writing', async () => {
    class GuardVfs extends MemoryVfs {
      rmrfs: string[] = []
      override async rmrf(dir: string): Promise<void> {
        this.rmrfs.push(dir)
        await super.rmrf(dir)
      }
    }
    const vfs = new GuardVfs()
    const tree = new DurableTree(vfs)
    await tree.putApp({
      id: 'safe-1',
      name: '安全写',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      files: { 'index.html': '<p>a</p>', 'keep.js': '1' },
      messages: [msg({ id: 'm0', role: 'assistant', content: '写了' })],
    })
    await tree.putApp({
      id: 'safe-1',
      name: '安全写',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      files: { 'index.html': '<p>b</p>', 'keep.js': '1' },
      messages: [
        msg({ id: 'm0', role: 'assistant', content: '写了' }),
        msg({ id: 'm1', role: 'assistant', content: '改了' }),
      ],
    })
    assert.equal(
      vfs.rmrfs.some((dir) => dir === 'apps/safe-1/files' || dir.startsWith('apps/safe-1/files/')),
      false,
    )
    assert.equal(await readText(vfs, 'apps/safe-1/files/keep.js'), '1')
  })

  it('writeChatJsonl encodes only the new suffix when lines grow', async () => {
    const vfs = new MemoryVfs()
    await writeChatJsonl(vfs, 'chat.jsonl', [
      msg({ id: 'a', role: 'user', content: 'hi' }),
    ])
    const first = await vfs.readBytes('chat.jsonl')
    assert.ok(first)
    await writeChatJsonl(vfs, 'chat.jsonl', [
      msg({ id: 'a', role: 'user', content: 'hi' }),
      msg({ id: 'b', role: 'assistant', content: 'ok' }),
    ])
    const second = await vfs.readBytes('chat.jsonl')
    assert.ok(second)
    assert.ok(second.byteLength > first.byteLength)
    const text = await readText(vfs, 'chat.jsonl')
    const lines = (text || '').trim().split('\n')
    assert.equal(lines.length, 2)
    assert.match(lines[0] || '', /"id":"a"/)
    assert.match(lines[1] || '', /"id":"b"/)
  })
})
