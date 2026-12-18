import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  FEEDBACK_DIAGNOSTIC_BODY_LEN,
  FEEDBACK_DIAGNOSTIC_RANDOM_LEN,
  feedbackDiagnosticBodyValid,
  feedbackDiagnosticFormatCode,
  generateFeedbackDiagnosticCode,
  parseFeedbackDiagnosticCode,
} from './feedbackDiagnosticCode.ts'
import {
  buildFeedbackLocatePack,
  assertFeedbackLocatePackClean,
} from './feedbackLocatePack.ts'
import {
  clearFeedbackLocateOutboxForTests,
  enqueueFeedbackLocateOutbox,
  listFeedbackLocateOutbox,
  removeFeedbackLocateOutbox,
} from './feedbackLocateOutbox.ts'

describe('feedbackDiagnosticCode', () => {
  it('uses secure random and validates checksum', () => {
    let calls = 0
    const code = generateFeedbackDiagnosticCode(() => {
      calls += 1
      return Uint8Array.from([4, 18, 36, 72, 144, 11, 29, 55])
    })
    assert.ok(calls >= 1)
    assert.equal(code.body.length, FEEDBACK_DIAGNOSTIC_BODY_LEN)
    assert.ok(feedbackDiagnosticBodyValid(code.body))
    assert.doesNotMatch(code.formatted, /[01OI]/)
    const parsed = parseFeedbackDiagnosticCode(
      code.formatted.toLowerCase().replace(/-/g, ''),
    )
    assert.equal(parsed.ok, true)
    if (parsed.ok) assert.equal(parsed.formatted, code.formatted)
  })

  it('builds locate pack without conversation fields', () => {
    const code = generateFeedbackDiagnosticCode(() =>
      Uint8Array.from([2, 4, 8, 16, 32, 64, 3, 9]),
    )
    const pack = buildFeedbackLocatePack({
      diagnosticCode: code.formatted,
      diagnosticCodeIssuedAt: code.issuedAt,
      surface: 'home-chat',
      intent: 'reply_dislike',
      appVersion: '1.0.0',
      category: 'problem',
      message: '回复不对',
    })
    assert.equal(pack.surface, 'home-chat')
    assert.throws(() =>
      assertFeedbackLocatePackClean({
        format: pack.format,
        session: { messages: [] },
      }),
    )
    assert.equal('session' in pack, false)
    assert.equal('images' in pack, false)
  })

  it('reuses the same code in outbox until cancelled', () => {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    })
    try {
      const code = generateFeedbackDiagnosticCode(() =>
        Uint8Array.from([5, 10, 20, 40, 80, 7, 14, 28]),
      )
      const pack = buildFeedbackLocatePack({
        diagnosticCode: code.formatted,
        diagnosticCodeIssuedAt: code.issuedAt,
        surface: 'studio',
        intent: 'submit_feedback',
        appVersion: '1.0.0',
        category: 'problem',
        message: '预览失败',
      })
      enqueueFeedbackLocateOutbox(pack)
      enqueueFeedbackLocateOutbox(pack)
      assert.equal(listFeedbackLocateOutbox().length, 1)
      const again = generateFeedbackDiagnosticCode(() =>
        Uint8Array.from([6, 12, 24, 48, 96, 8, 16, 32]),
      )
      assert.notEqual(again.formatted, pack.diagnosticCode)
      removeFeedbackLocateOutbox(pack.diagnosticCode)
      assert.equal(listFeedbackLocateOutbox().length, 0)
    } finally {
      clearFeedbackLocateOutboxForTests()
    }
  })

})