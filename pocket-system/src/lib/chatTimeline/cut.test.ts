import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage, PocketApp } from '../../types.ts'
import { DurableTree } from '../durableStore/tree.ts'
import { MemoryVfs } from '../durableStore/memoryVfs.ts'
import { readText } from '../durableStore/vfs.ts'
import { searchAppHistory } from '../agent/appHistory.ts'
import { chatSegmentRel, liveChatRel } from './cut.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> & Partial<ChatMessage>,
): ChatMessage {
  return { createdAt: 1_000, ...partial }
}

function app(messages: ChatMessage[], extra: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'ledger',
    name: '记账',
    description: '',
    entry: 'index.html',
    createdAt: 1,
    updatedAt: 1,
    files: { 'index.html': '<p>账</p>' },
    messages,
    harnessSession: { id: 'hsess-live', analyzedThrough: 0 },
    taskBrief: '记下开支',
    ...extra,
  }
}

describe('cutLiveChatSegment', () => {
  it('renames chat.jsonl without rewriting it and archives the session', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const messages = [
      msg({ id: 'u', role: 'user', content: '做一页记账', createdAt: 5_000 }),
      msg({ id: 'a', role: 'assistant', content: '已写好', createdAt: 6_000 }),
    ]
    const source = app(messages)
    await tree.putApp(source)
    const before = await vfs.readBytes(liveChatRel(source.id))
    assert.ok(before)
    const result = await tree.cutLiveChatSegment(source)
    assert.equal(result.cut, true)
    assert.equal(result.sessionId, 'hsess-live')
    assert.deepEqual(result.app.messages, [])
    assert.equal(result.app.harnessSession, undefined)
    assert.equal(result.app.taskBrief, null)
    assert.equal(result.app.pendingSegmentSeed?.lastUser, '做一页记账')
    const segment = await vfs.readBytes(chatSegmentRel(source.id, 5_000))
    assert.ok(segment)
    assert.equal(segment.byteLength, before.byteLength)
    assert.equal(await vfs.readBytes(liveChatRel(source.id)), null)
    const stored = await tree.getSession('hsess-live')
    assert.equal(stored?.status, 'archived')
    assert.equal(stored?.appId, 'ledger')
    const again = await tree.cutLiveChatSegment(source)
    const names = await vfs.list(`apps/${source.id}/chat`)
    assert.deepEqual(
      names.filter((name) => name.endsWith('.jsonl')),
      ['5000.jsonl'],
    )
    assert.equal(again.app.chatSegments?.length, 1)
    const againSession = await tree.getSession('hsess-live')
    const hitsBefore = searchAppHistory({
      appId: 'ledger',
      query: '记账',
      live: [],
      sessions: stored ? [stored] : [],
    })
    const hitsAfter = searchAppHistory({
      appId: 'ledger',
      query: '记账',
      live: [],
      sessions: againSession ? [againSession] : [],
    })
    assert.equal(hitsAfter.count, hitsBefore.count)
    assert.ok(hitsAfter.count > 0)
  })

  it('keeps chat.jsonl when rename has not happened yet', async () => {
    class FailOnce extends MemoryVfs {
      armed = true
      override async rename(from: string, to: string): Promise<void> {
        if (this.armed && to.includes('/chat/') && to.endsWith('.jsonl')) {
          this.armed = false
          throw new Error('rename stopped')
        }
        await super.rename(from, to)
      }
    }
    const vfs = new FailOnce()
    const tree = new DurableTree(vfs)
    const source = app([
      msg({ id: 'u', role: 'user', content: '做一页记账', createdAt: 5_000 }),
    ])
    await tree.putApp(source)
    const before = await readText(vfs, liveChatRel(source.id))
    await assert.rejects(() => tree.cutLiveChatSegment(source))
    assert.equal(await readText(vfs, liveChatRel(source.id)), before)
    const loaded = await tree.getApp(source.id)
    assert.ok(loaded)
    const second = await tree.cutLiveChatSegment(loaded)
    assert.equal(second.cut, true)
    assert.equal(second.app.chatSegments?.length, 1)
    const names = await vfs.list(`apps/${source.id}/chat`)
    assert.deepEqual(
      names.filter((name) => name.endsWith('.jsonl')),
      ['5000.jsonl'],
    )
    assert.equal(await vfs.exists(liveChatRel(source.id)), false)
  })
})
