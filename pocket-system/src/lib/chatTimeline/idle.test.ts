import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { DurableTree } from '../durableStore/tree.ts'
import { MemoryVfs } from '../durableStore/memoryVfs.ts'
import { searchAppHistory } from '../agent/appHistory.ts'
import type { HarnessChatSession } from '../harness/types.ts'
import { chatSegmentRel } from './cut.ts'

function archived(id: string, appId: string): HarnessChatSession {
  return {
    id,
    source: 'studio',
    appId,
    title: '记账',
    status: 'archived',
    createdAt: 5_000,
    updatedAt: 6_000,
    archivedAt: 6_000,
    analyzedThrough: 2,
    messages: [
      { role: 'user', content: '做一页记账' },
      { role: 'assistant', content: '已写好' },
    ],
    transcript: [
      { id: 'u', role: 'user', content: '做一页记账', createdAt: 5_000 },
      { id: 'a', role: 'assistant', content: '已写好', createdAt: 6_000 },
    ],
  }
}

describe('chat segment migration', () => {
  it('turns one archived session into a segment file and leaves search unchanged', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const app: PocketApp = {
      id: 'ledger',
      name: '记账',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      files: { 'index.html': '<p>账</p>' },
      messages: [],
    }
    await tree.putApp(app)
    const session = archived('hsess-old', 'ledger')
    await tree.putSession(session)
    const other = archived('hsess-other', 'notes')
    await tree.putSession(other)
    const before = searchAppHistory({
      appId: 'ledger',
      query: '记账',
      live: [],
      sessions: [session],
    })
    const more = await tree.runChatSegmentIdle()
    assert.equal(more, true)
    const text = await vfs.readBytes(chatSegmentRel('ledger', 5_000))
    assert.ok(text)
    assert.equal(await vfs.exists('harness/sessions/hsess-old.json'), true)
    const loaded = await tree.getApp('ledger')
    assert.equal(loaded?.chatSegments?.length, 1)
    assert.equal(loaded?.chatSegments?.[0]?.firstLine, '做一页记账')
    const after = searchAppHistory({
      appId: 'ledger',
      query: '记账',
      live: [],
      sessions: [session],
    })
    assert.equal(after.count, before.count)
    const rest = await tree.runChatSegmentIdle()
    assert.equal(rest, false)
    assert.equal(await vfs.exists(chatSegmentRel('notes', 5_000)), false)
    const notes = await tree.getApp('notes')
    assert.equal(notes, undefined)
  })
})
