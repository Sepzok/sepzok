import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyBubbleSnooze,
  BUBBLE_SNOOZE_MS,
  bubbleSessionToken,
  bubbleSignature,
  clipBubbleText,
  isBubbleSnoozed,
  latestAssistantReply,
  resolveParkedSpeech,
  shouldLiftOnceSnooze,
  shouldOfferParkedDoneSpeech,
  shouldOfferParkedUseButton,
} from './speechBubble.ts'
import type { ChatMessage } from '../../types.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'

function msg(
  partial: Partial<ChatMessage> & Pick<ChatMessage, 'id' | 'role' | 'content'>,
): ChatMessage {
  return { createdAt: 1, ...partial }
}

describe('bubble snooze', () => {
  it('once only hides the same signature', () => {
    const speech = { kind: 'reply' as const, text: '改好了' }
    const sig = bubbleSignature(speech)
    const snooze = applyBubbleSnooze('once', 0, 'app:1', sig)
    assert.equal(isBubbleSnoozed(snooze, 10, 'app:1', sig), true)
    assert.equal(
      isBubbleSnoozed(snooze, 10, 'app:1', bubbleSignature({ kind: 'ask', text: '行吗' })),
      false,
    )
  })

  it('status signature stays stable so closing hides later status until a new kind', () => {
    const thinking = bubbleSignature({ kind: 'status', text: '思考中…' })
    const editing = bubbleSignature({
      kind: 'status',
      text: '正在改界面…',
      notes: 'write_file',
    })
    assert.equal(thinking, 'status')
    assert.equal(editing, thinking)
    const snooze = applyBubbleSnooze('once', 0, 'app:1', thinking)
    assert.equal(isBubbleSnoozed(snooze, 10, 'app:1', editing), true)
    assert.equal(
      isBubbleSnoozed(snooze, 10, 'app:1', bubbleSignature({ kind: 'ask', text: '行吗' })),
      false,
    )
    assert.equal(shouldLiftOnceSnooze(snooze, { kind: 'status', text: '还在改' }), false)
    assert.equal(shouldLiftOnceSnooze(snooze, { kind: 'ask', text: '行吗' }), true)
    assert.equal(shouldLiftOnceSnooze(snooze, null), true)
    assert.equal(
      shouldLiftOnceSnooze({ id: 'session', token: 'app:1' }, { kind: 'ask', text: '行吗' }),
      false,
    )
  })

  it('timed snooze expires and session snooze lifts on a new token', () => {
    const until = applyBubbleSnooze('1m', 1_000, 'app:1', 'status:x')
    assert.equal(until.id, 'until')
    assert.equal(isBubbleSnoozed(until, 1_000 + BUBBLE_SNOOZE_MS['1m'] - 1, 'app:1', 's'), true)
    assert.equal(isBubbleSnoozed(until, 1_000 + BUBBLE_SNOOZE_MS['1m'], 'app:1', 's'), false)
    const session = applyBubbleSnooze('session', 0, 'app:1', 's')
    assert.equal(isBubbleSnoozed(session, 9_999, 'app:1', 's'), true)
    assert.equal(isBubbleSnoozed(session, 9_999, 'app:2', 's'), false)
    assert.equal(bubbleSessionToken('a', 12), 'a:12')
  })

})

describe('parked speech', () => {
  it('prefers ask, then continue, then status; idle stays hidden', () => {
    assert.deepEqual(
      resolveParkedSpeech({
        awaitingUser: true,
        askText: '这样可以吗？',
        pendingContinue: true,
        busy: true,
        statusText: '正在改界面…',
        replyText: '改好了',
      }),
      { kind: 'ask', text: '这样可以吗？' },
    )
    assert.equal(
      resolveParkedSpeech({
        awaitingUser: false,
        pendingContinue: true,
        busy: false,
        continueText: '还要继续吗',
      })?.kind,
      'continue',
    )
    assert.equal(
      resolveParkedSpeech({
        awaitingUser: false,
        pendingContinue: false,
        busy: true,
        statusText: '正在改界面…',
      })?.text,
      '正在改界面…',
    )
    assert.equal(
      resolveParkedSpeech({
        awaitingUser: false,
        pendingContinue: false,
        busy: false,
        replyText: '改好了',
      }),
      null,
    )
    assert.equal(
      resolveParkedSpeech({
        awaitingUser: false,
        pendingContinue: false,
        busy: false,
      }),
      null,
    )
    assert.deepEqual(
      resolveParkedSpeech({
        awaitingUser: false,
        pendingContinue: false,
        busy: false,
        parkedDone: true,
        replyText: '这一轮改好了',
      }),
      { kind: 'reply', text: '这一轮改好了' },
    )
    assert.equal(
      resolveParkedSpeech({
        awaitingUser: true,
        askText: '这样可以吗？',
        pendingContinue: false,
        busy: false,
        parkedDone: true,
        replyText: '这一轮改好了',
      })?.kind,
      'ask',
    )
  })

  it('offers parked-done speech only after a finished background run', () => {
    const finished = {
      sessionActive: false,
      busy: false,
      awaitingUser: false,
      pendingContinue: false,
      stopReason: 'finished',
    }
    assert.equal(shouldOfferParkedDoneSpeech(finished), true)
    assert.equal(
      shouldOfferParkedDoneSpeech({ ...finished, sessionActive: true }),
      false,
    )
    assert.equal(
      shouldOfferParkedDoneSpeech({ ...finished, busy: true }),
      false,
    )
    assert.equal(
      shouldOfferParkedDoneSpeech({ ...finished, awaitingUser: true }),
      false,
    )
    assert.equal(
      shouldOfferParkedDoneSpeech({ ...finished, pendingContinue: true }),
      false,
    )
    assert.equal(
      shouldOfferParkedDoneSpeech({ ...finished, stopReason: 'aborted' }),
      false,
    )
    assert.equal(
      shouldOfferParkedDoneSpeech({
        ...finished,
        stopReason: 'aborted',
        hasEntryFile: true,
      }),
      true,
    )
    assert.equal(
      shouldOfferParkedDoneSpeech({
        ...finished,
        stopReason: 'incomplete',
        hasEntryFile: true,
      }),
      true,
    )
    assert.equal(
      shouldOfferParkedDoneSpeech({
        ...finished,
        stopReason: 'incomplete',
        hasEntryFile: false,
      }),
      false,
    )
    assert.equal(
      shouldOfferParkedDoneSpeech({ ...finished, stopReason: null }),
      false,
    )
    assert.equal(
      shouldOfferParkedUseButton({
        offerDoneSpeech: true,
        isPendingCreate: false,
        isHomeApp: false,
      }),
      true,
    )
    assert.equal(
      shouldOfferParkedUseButton({
        offerDoneSpeech: true,
        isPendingCreate: true,
        isHomeApp: false,
      }),
      false,
    )
    assert.equal(
      shouldOfferParkedUseButton({
        offerDoneSpeech: true,
        isPendingCreate: true,
        isHomeApp: false,
        hasEntryFile: true,
      }),
      true,
    )
    assert.equal(
      shouldOfferParkedUseButton({
        offerDoneSpeech: true,
        isPendingCreate: false,
        isHomeApp: true,
      }),
      false,
    )
    assert.equal(
      shouldOfferParkedUseButton({
        offerDoneSpeech: false,
        isPendingCreate: false,
        isHomeApp: false,
      }),
      false,
    )
  })

  it('clips long copy and skips tool rows for the last reply', () => {
    setLocaleForTests('zh-CN')
    assert.equal(clipBubbleText('a'.repeat(200)).endsWith('…'), true)
    assert.equal(
      latestAssistantReply([
        msg({ id: '1', role: 'user', content: '改一下' }),
        msg({ id: '2', role: 'assistant', kind: 'tool', content: 'write_file' }),
        msg({ id: '3', role: 'assistant', kind: 'assistant', content: '  做好了  ' }),
      ]),
      '做好了',
    )
    assert.equal(
      latestAssistantReply([
        msg({ id: '1', role: 'user', content: '改一下' }),
        msg({
          id: 'en',
          role: 'assistant',
          kind: 'assistant',
          content: "I'll check the workspace first, then draft the plan.",
        }),
        msg({ id: 'zh', role: 'assistant', kind: 'assistant', content: '做好了' }),
      ]),
      '做好了',
    )
    assert.equal(
      latestAssistantReply([
        msg({ id: '1', role: 'user', content: '改一下' }),
        msg({
          id: 'en',
          role: 'assistant',
          kind: 'assistant',
          content: "I'll check the workspace first, then draft the plan.",
        }),
        msg({ id: 'c', role: 'assistant', kind: 'chat', content: 'Done for now.' }),
      ]),
      'Done for now.',
    )
    assert.equal(
      latestAssistantReply([
        msg({ id: '1', role: 'user', content: '改一下' }),
        msg({
          id: 'en',
          role: 'assistant',
          kind: 'assistant',
          content: "I'll check the workspace first, then draft the plan.",
        }),
      ]),
      null,
    )
  })
})
