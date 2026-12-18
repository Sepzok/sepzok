import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../../types.ts'
import {
  latestHostVoiceCreateResetAt,
  resolveHostVoiceCreateContext,
} from './createContext.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> &
    Partial<ChatMessage>,
): ChatMessage {
  return { role: 'user', content: '', createdAt: 1, ...partial }
}

describe('resolveHostVoiceCreateContext', () => {
  it('picks the latest handoff row in the segment', () => {
    const out = resolveHostVoiceCreateContext([
      msg({
        id: 'h1',
        role: 'assistant',
        content: '',
        kind: 'handoff',
        handoffAppId: 'app-a',
        createdAt: 10,
      }),
      msg({
        id: 'h2',
        role: 'assistant',
        content: '',
        kind: 'handoff',
        handoffAppId: 'app-b',
        createdAt: 20,
      }),
    ])
    assert.deepEqual(out, { appId: 'app-b', source: 'handoff' })
  })

  it('edit_app on assistant bubbles wins when newer', () => {
    const out = resolveHostVoiceCreateContext([
      msg({
        id: 'h1',
        role: 'assistant',
        content: '',
        kind: 'handoff',
        handoffAppId: 'app-old',
        createdAt: 5,
      }),
      msg({
        id: 'a1',
        role: 'assistant',
        content: 'ok',
        createdAt: 9,
        hostActions: [{ tool: 'edit_app', appId: 'app-edit', name: '记账' }],
      }),
    ])
    assert.deepEqual(out, {
      appId: 'app-edit',
      name: '记账',
      source: 'edit_app',
    })
  })

  it('clears previous edit_app context when navigating to create a new app', () => {
    const messages: ChatMessage[] = [
      msg({
        id: 'a1',
        role: 'assistant',
        content: '已进入组间休息修改对话',
        createdAt: 10,
        hostActions: [{ tool: 'edit_app', appId: 'app-rest', name: '组间休息' }],
      }),
      msg({
        id: 'a2',
        role: 'assistant',
        content: '已进入创建',
        createdAt: 20,
        hostActions: [
          { tool: 'navigate_host', destination: 'create', seedDraft: '做一个简单的时钟' },
        ],
      }),
    ]
    assert.equal(resolveHostVoiceCreateContext(messages), null)
    assert.equal(latestHostVoiceCreateResetAt(messages), 20)

    const laterEdit = resolveHostVoiceCreateContext([
      ...messages,
      msg({
        id: 'a3',
        role: 'assistant',
        content: '已进入修改',
        createdAt: 30,
        hostActions: [{ tool: 'edit_app', appId: 'app-clock', name: '简单时钟' }],
      }),
    ])
    assert.deepEqual(laterEdit, {
      appId: 'app-clock',
      name: '简单时钟',
      source: 'edit_app',
    })
  })
})