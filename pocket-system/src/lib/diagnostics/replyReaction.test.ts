import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { hostStorageGet } from '../hostStorage.ts'
import {
  isReplyHelpfulMarked,
  markReplyHelpful,
  replyReactionKey,
  sendReplyHelpful,
} from './replyReaction.ts'

const memory = new Map<string, string>()
const original = globalThis.localStorage

beforeEach(() => {
  memory.clear()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return memory.has(key) ? memory.get(key)! : null
      },
      setItem(key: string, value: string) {
        memory.set(key, value)
      },
      removeItem(key: string) {
        memory.delete(key)
      },
    },
  })
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: original,
  })
})

describe('replyReactionKey', () => {
  it('is stable and differs for different reply text', () => {
    const a = replyReactionKey('回复甲')
    const b = replyReactionKey('回复甲')
    const c = replyReactionKey('回复乙')
    assert.equal(a, b)
    assert.notEqual(a, c)
    assert.match(a, /^sepzok\.reply\.helpful\.[0-9a-f]{8}$/)
  })
})

describe('sendReplyHelpful', () => {
  it('does not record a successful vote without a hosted service', async () => {
    const reply = 'offline reply'
    await assert.rejects(sendReplyHelpful({ reply, surface: 'voice' }), { name: 'CloudNotConfiguredError' })
    assert.equal(isReplyHelpfulMarked(reply), false)
  })

  const reply = '测试回复正文'

  it('submits on first call, marks, then returns already without a second submit', async () => {
    let submitCalls = 0
    const submit = async () => {
      submitCalls += 1
    }
    assert.equal(isReplyHelpfulMarked(reply), false)
    assert.equal(
      await sendReplyHelpful({ reply, surface: 'voice', submit }),
      'sent',
    )
    assert.equal(submitCalls, 1)
    assert.equal(isReplyHelpfulMarked(reply), true)
    assert.equal(
      await sendReplyHelpful({ reply, surface: 'voice', submit }),
      'already',
    )
    assert.equal(submitCalls, 1)
  })

  it('does not mark when submit throws', async () => {
    const reply = '另一段回复'
    let submitCalls = 0
    await assert.rejects(
      () =>
        sendReplyHelpful({
          reply,
          surface: 'studio',
          submit: async () => {
            submitCalls += 1
            throw new Error('network')
          },
        }),
      /network/,
    )
    assert.equal(submitCalls, 1)
    assert.equal(isReplyHelpfulMarked(reply), false)
    assert.equal(hostStorageGet(replyReactionKey(reply)), null)
  })

  it('markReplyHelpful makes sendReplyHelpful skip submit', async () => {
    let submitCalls = 0
    markReplyHelpful('已标记')
    assert.equal(
      await sendReplyHelpful({
        reply: '已标记',
        surface: 'project',
        submit: async () => {
          submitCalls += 1
        },
      }),
      'already',
    )
    assert.equal(submitCalls, 0)
  })
})