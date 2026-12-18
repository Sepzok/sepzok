import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import {
  appsWithLiveDraft,
  chatsListApps,
  filterManageConversations,
  isManageConversation,
} from './manageConversations.ts'

function app(partial: Partial<PocketApp> & Pick<PocketApp, 'id'>): PocketApp {
  return {
    name: partial.name ?? partial.id,
    description: '',
    files: {},
    entry: '',
    messages: [],
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  }
}

describe('manageConversations', () => {
  it('keeps a live draft even with empty messages', () => {
    const listed = app({ id: 'draft-1', messages: [] })
    const withMsgs = app({
      id: 'chat-1',
      messages: [{ id: 'm', role: 'user', content: 'hi', createdAt: 20 }],
      conversation: { preview: 'hi', at: 20 },
    })
    const idle = app({ id: 'idle-1' })
    const marked = app({
      id: 'marked-1',
      conversation: { preview: '上次说到预览', at: 9 },
    })
    assert.equal(isManageConversation(listed, 'draft-1'), true)
    assert.equal(isManageConversation(idle, 'draft-1'), false)
    assert.equal(isManageConversation(marked), true)
    assert.equal(
      isManageConversation(
        app({ id: 'pending-preview', conversation: { preview: '', at: 99 } }),
      ),
      true,
      'empty preview still lists the row for title/icon first paint',
    )
    assert.equal(
      isManageConversation(
        app({ id: 'ghost', conversation: { preview: '  ', at: 99 } }),
      ),
      true,
    )
    assert.deepEqual(
      filterManageConversations(
        [listed, withMsgs, idle, marked, app({ id: 'pending-preview', conversation: { preview: '', at: 50 } })],
        'draft-1',
      ).map((row) => row.id),
      ['draft-1', 'pending-preview', 'chat-1', 'marked-1'],
    )
  })

  it('prepends a pending draft that is not in apps', () => {
    const withMsgs = app({
      id: 'chat-1',
      messages: [{ id: 'm', role: 'user', content: 'hi', createdAt: 1 }],
    })
    const merged = appsWithLiveDraft([withMsgs], {
      id: 'pending',
      name: '未命名',
    })
    assert.deepEqual(merged.map((row) => row.id), ['pending', 'chat-1'])
    assert.deepEqual(
      filterManageConversations(merged, 'pending').map((row) => row.id),
      ['pending', 'chat-1'],
    )
  })

  it('does not duplicate a draft already in apps', () => {
    const listed = app({ id: 'draft-1', name: '进行中' })
    const merged = appsWithLiveDraft([listed], { id: 'draft-1', name: '进行中' })
    assert.equal(merged.length, 1)
    assert.equal(merged[0]?.id, 'draft-1')
  })

  it('keeps deleted-app chats out of the default list', () => {
    const live = app({
      id: 'live',
      messages: [{ id: 'm', role: 'user', content: 'hi', createdAt: 2 }],
      conversation: { preview: 'hi', at: 2 },
    })
    const gone = app({
      id: 'gone',
      archivedAt: 9,
      messages: [{ id: 'm', role: 'user', content: '旧', createdAt: 1 }],
      conversation: { preview: '旧', at: 1 },
    })
    const idleGone = app({ id: 'idle-gone', archivedAt: 8 })
    assert.deepEqual(
      chatsListApps({
        active: [live],
        archived: [gone, idleGone],
        showDeleted: false,
      }).map((row) => row.id),
      ['live'],
    )
    assert.deepEqual(
      chatsListApps({
        active: [live],
        archived: [gone, idleGone],
        showDeleted: true,
      }).map((row) => row.id),
      ['gone'],
    )
  })
})
