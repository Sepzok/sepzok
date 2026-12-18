import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../../types.ts'
import {
  buildVoiceChatThreadItems,
  carryOverFromMessages,
  carryOverPromptText,
  firstThreadMessageAt,
  initialVoiceChatArchiveFrom,
  pendingSeedFromCarryOver,
  trailingVoiceChatLiveAskId,
  trailingVoiceChatNextSteps,
  visibleArchiveEndIndex,
  VOICE_CHAT_LOADED_SEGMENT_CAP,
  type VoiceChatArchivedSegment,
} from './thread.ts'
function msg(
  id: string,
  role: 'user' | 'assistant',
  content: string,
  createdAt: number,
): ChatMessage {
  return { id, role, content, createdAt, kind: 'chat' } as ChatMessage
}

function handoff(id: string, appId: string, createdAt: number): ChatMessage {
  return {
    id,
    role: 'assistant',
    content: '',
    createdAt,
    kind: 'handoff',
    handoffAppId: appId,
  } as ChatMessage
}

describe('carryOverFromMessages', () => {
  it('keeps only the last question and the last reply', () => {
    const carry = carryOverFromMessages([
      msg('1', 'user', '第一问', 1),
      msg('2', 'assistant', '第一答', 2),
      msg('3', 'user', '第二问', 3),
      msg('4', 'assistant', '第二答', 4),
    ])
    assert.deepEqual(carry, { lastUser: '第二问', lastAssistant: '第二答' })
  })

  it('ignores handoff rows and blank text', () => {
    const carry = carryOverFromMessages([
      msg('1', 'user', '只有这一问', 1),
      handoff('h', 'app-1', 2),
      msg('3', 'assistant', '   ', 3),
    ])
    assert.deepEqual(carry, { lastUser: '只有这一问', lastAssistant: '' })
  })

  it('returns null when there is no text to carry', () => {
    assert.equal(carryOverFromMessages([handoff('h', 'app-1', 1)]), null)
    assert.equal(carryOverFromMessages([]), null)
  })

  it('clips long text so the prompt stays small', () => {
    const long = '字'.repeat(500)
    const carry = carryOverFromMessages([msg('1', 'user', long, 1)])
    assert.ok(carry)
    assert.ok(carry.lastUser.length <= 200)
    assert.ok(carry.lastUser.endsWith('…'))
  })
})

describe('carryOverPromptText / pendingSeedFromCarryOver', () => {
  it('is empty without a carry and names the last question when present', () => {
    assert.equal(carryOverPromptText(null), '')
    const text = carryOverPromptText({ lastUser: '怎么建应用', lastAssistant: '点底栏' })
    assert.match(text, /怎么建应用/)
    assert.match(text, /点底栏/)
  })

  it('turns a carry into the creation seed shape', () => {
    assert.equal(pendingSeedFromCarryOver(null), null)
    assert.deepEqual(
      pendingSeedFromCarryOver({ lastUser: 'a', lastAssistant: 'b' }),
      { lastUser: 'a', lastAssistant: 'b', taskBrief: null },
    )
  })
})

describe('firstThreadMessageAt', () => {
  it('skips handoff rows so a segment never starts on a handoff line', () => {
    assert.equal(
      firstThreadMessageAt([handoff('h', 'app-1', 5), msg('1', 'user', 'hi', 9)]),
      9,
    )
    assert.equal(firstThreadMessageAt([handoff('h', 'app-1', 5)]), null)
  })
})

describe('buildVoiceChatThreadItems', () => {
  const seg = (startedAt: number, messages: ChatMessage[]): VoiceChatArchivedSegment => ({
    startedAt,
    messages,
  })

  it('without archive, shows the current thread with no divider', () => {
    const items = buildVoiceChatThreadItems({
      archive: [],
      current: [msg('1', 'user', 'a', 1)],
      now: 100,
    })
    assert.deepEqual(items.map((i) => i.type), ['message'])
  })

  it('puts a divider between archived segments and before the current segment', () => {
    const items = buildVoiceChatThreadItems({
      archive: [
        seg(10, [msg('a1', 'user', 'old-1', 10)]),
        seg(50, [msg('a2', 'user', 'old-2', 50)]),
      ],
      current: [msg('c1', 'user', 'now', 90)],
      now: 100,
    })
    assert.deepEqual(
      items.map((i) => i.type),
      ['message', 'divider', 'message', 'divider', 'message'],
    )
    const dividers = items.flatMap((i) => (i.type === 'divider' ? [i.at] : []))
    assert.deepEqual(dividers, [50, 90])
  })

  it('labels only the archive-to-current boundary as newBelow', () => {
    const items = buildVoiceChatThreadItems({
      archive: [
        seg(10, [msg('a1', 'user', 'old-1', 10)]),
        seg(50, [msg('a2', 'user', 'old-2', 50)]),
        seg(80, [msg('a3', 'user', 'old-3', 80)]),
      ],
      current: [msg('c1', 'user', 'now', 90)],
      now: 100,
    })
    const dividers = items.filter((i) => i.type === 'divider')
    assert.equal(dividers.length, 3)
    assert.deepEqual(
      dividers.map((d) => (d.type === 'divider' ? d.labelKind : '')),
      ['timeOnly', 'timeOnly', 'newBelow'],
    )
  })

  it('keeps a trailing divider when the current segment is empty', () => {
    const items = buildVoiceChatThreadItems({
      archive: [seg(10, [msg('a1', 'user', 'old', 10)])],
      current: [],
      now: 500,
    })
    const last = items.at(-1)
    assert.equal(last?.type, 'divider')
    assert.equal(last?.type === 'divider' ? last.at : -1, 500)
  })

  it('renders handoff rows inline in the thread', () => {
    const items = buildVoiceChatThreadItems({
      archive: [],
      current: [msg('1', 'user', 'hi', 1), handoff('h', 'app-9', 2)],
      now: 3,
    })
    assert.deepEqual(items.map((i) => i.type), ['message', 'handoff'])
  })
})

describe('voice chat archive window', () => {
  it('starts with the newest archived segments within the cap', () => {
    assert.equal(initialVoiceChatArchiveFrom(0), 0)
    assert.equal(initialVoiceChatArchiveFrom(5, VOICE_CHAT_LOADED_SEGMENT_CAP), 3)
  })

  it('trims the visible archive top when prepending would exceed the cap', () => {
    assert.equal(visibleArchiveEndIndex(5, 2, VOICE_CHAT_LOADED_SEGMENT_CAP), 4)
    assert.equal(visibleArchiveEndIndex(2, 0, VOICE_CHAT_LOADED_SEGMENT_CAP), 2)
  })
})

describe('trailingVoiceChatNextSteps', () => {
  it('keeps nextSteps from the last assistant message even when followed by a handoff row', () => {
    const reply: ChatMessage = {
      ...msg('a1', 'assistant', '已打开创作', 2),
      nextSteps: ['换成深色主题', '再加一个提醒'],
    }
    assert.deepEqual(
      trailingVoiceChatNextSteps([
        msg('u1', 'user', '做个记账', 1),
        reply,
        handoff('h1', 'app-1', 3),
      ]),
      ['换成深色主题', '再加一个提醒'],
    )
  })

  it('returns empty when the last chat message is from the user or the segment is blank', () => {
    const reply: ChatMessage = {
      ...msg('a1', 'assistant', '好的', 1),
      nextSteps: ['看看应用'],
    }
    assert.deepEqual(
      trailingVoiceChatNextSteps([reply, msg('u2', 'user', '谢谢', 2)]),
      [],
    )
    assert.deepEqual(trailingVoiceChatNextSteps([]), [])
  })

  it('tracks live ask id and suppresses trailing nextSteps while awaiting choice', () => {
    const askRow: ChatMessage = {
      id: 'ask-1',
      role: 'assistant',
      content: '要修改「组间休息」，还是新建一个简单时钟？',
      createdAt: 2,
      kind: 'ask',
      askPurpose: 'choice',
      askOptions: ['修改「组间休息」', '新建一个简单时钟'],
    }
    assert.equal(trailingVoiceChatLiveAskId([msg('u1', 'user', '修改简单时钟', 1), askRow]), 'ask-1')
    assert.deepEqual(trailingVoiceChatNextSteps([askRow]), [])
    assert.equal(
      trailingVoiceChatLiveAskId([askRow, msg('u2', 'user', '新建一个简单时钟', 3)]),
      null,
    )
  })
})

