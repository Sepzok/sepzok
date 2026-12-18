import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import type { SessionInspectorRow } from '../llm/sessionInspector.ts'
import type { SentFeedbackRecord } from './sentFeedback.ts'
import {
  startOfficialUserFeedbackSend,
  type OfficialFeedbackDraft,
} from './sendOfficialUserFeedback.ts'
import type { UserFeedbackPack } from './userFeedback.ts'

const modal = readFileSync(
  new URL('../../components/UserFeedbackModal.tsx', import.meta.url),
  'utf8',
)
const sender = readFileSync(
  new URL('./sendOfficialUserFeedback.ts', import.meta.url),
  'utf8',
)

function sessionRow(): SessionInspectorRow {
  return {
    id: 'live:app-1',
    title: '海报',
    appId: 'app-1',
    appName: '海报',
    appDeleted: false,
    source: 'studio',
    status: 'current',
    messageCount: 1,
    errorCount: 0,
    updatedAt: 2,
    createdAt: 1,
    excerpt: '卡住了',
    messages: [{ role: 'user', kind: 'chat', content: '卡住了' }],
  }
}

function draft(
  extras: Partial<OfficialFeedbackDraft> = {},
): OfficialFeedbackDraft {
  return {
    category: 'problem',
    message: '发送后界面卡住',
    source: 'settings',
    imageDataUrls: [],
    ...extras,
  }
}

function recordStub(pack: { message: string }): SentFeedbackRecord {
  return {
    id: 'fb1',
    sentAt: 1,
    category: 'problem',
    message: pack.message,
    source: 'settings',
    path: 'official',
    imageCount: 0,
    cloudId: 'diag_abc',
  }
}

describe('startOfficialUserFeedbackSend', () => {
  it('closes the composer before packing or intake', async () => {
    const order: string[] = []
    let releaseYield!: () => void
    const pending = startOfficialUserFeedbackSend(draft(), {
      close: () => order.push('close'),
      yieldForPaint: () =>
        new Promise((resolve) => {
          order.push('yield-wait')
          releaseYield = () => {
            order.push('yield')
            resolve()
          }
        }),
      readLlmTrace: async () => {
        order.push('read')
        return null
      },
      hasConsent: () => true,
      submit: async (pack: UserFeedbackPack) => {
        order.push('submit')
        assert.equal(pack.message, '发送后界面卡住')
        return { id: 'diag_abc' }
      },
      record: (pack) => {
        order.push('record')
        return recordStub(pack)
      },
      onDone: (_message, tone) => {
        order.push(`done:${tone ?? 'ok'}`)
      },
    })
    assert.deepEqual(order, ['close', 'yield-wait'])
    releaseYield()
    await pending
    assert.deepEqual(order, [
      'close',
      'yield-wait',
      'yield',
      'submit',
      'record',
      'done:ok',
    ])
  })

  it('does not start intake before the composer close returns', async () => {
    const order: string[] = []
    let releaseYield!: () => void
    const pending = startOfficialUserFeedbackSend(draft(), {
      close: () => order.push('close'),
      yieldForPaint: () =>
        new Promise((resolve) => {
          releaseYield = resolve
        }),
      hasConsent: () => true,
      submit: async () => {
        order.push('submit')
        return { id: 'diag_abc' }
      },
      record: (pack) => recordStub(pack),
    })
    assert.deepEqual(order, ['close'])
    releaseYield()
    await pending
    assert.deepEqual(order, ['close', 'submit'])
  })

  it('attaches session traces only after close and paint yield', async () => {
    const order: string[] = []
    let releaseYield!: () => void
    const pending = startOfficialUserFeedbackSend(
      draft({
        sessionRow: sessionRow(),
        sameAppSessionIds: ['live:app-1'],
      }),
      {
        close: () => order.push('close'),
        yieldForPaint: () =>
          new Promise((resolve) => {
            releaseYield = resolve
          }),
        readLlmTrace: async () => {
          order.push('read')
          return null
        },
        hasConsent: () => true,
        submit: async () => {
          order.push('submit')
          return { id: 'diag_abc' }
        },
        record: (pack) => recordStub(pack),
      },
    )
    assert.deepEqual(order, ['close'])
    releaseYield()
    await pending
    assert.deepEqual(order, ['close', 'read', 'submit'])
  })

  it('toasts an error after close when intake rejects', async () => {
    let closed = false
    let done: { message: string; tone?: 'ok' | 'error' } | null = null
    await startOfficialUserFeedbackSend(draft(), {
      close: () => {
        closed = true
      },
      yieldForPaint: async () => {},
      hasConsent: () => true,
      submit: async () => {
        throw new Error('线上拒绝')
      },
      onDone: (message, tone) => {
        done = { message, tone }
      },
    })
    assert.equal(closed, true)
    assert.equal(done?.tone, 'error')
    assert.equal(done?.message, '线上拒绝')
  })

  it('grants diagnostic consent in the background after close', async () => {
    const order: string[] = []
    await startOfficialUserFeedbackSend(draft(), {
      close: () => order.push('close'),
      yieldForPaint: async () => {},
      hasConsent: () => false,
      grantConsent: async () => {
        order.push('grant')
      },
      submit: async () => {
        order.push('submit')
        return { id: 'diag_abc' }
      },
      record: (pack) => recordStub(pack),
      onDone: () => order.push('done'),
    })
    assert.deepEqual(order[0], 'close')
    assert.ok(order.indexOf('grant') > order.indexOf('close'))
    assert.ok(order.indexOf('grant') < order.indexOf('submit'))
  })

  it('sends locate-only pack when locate is set without supplemental session or images', async () => {
    let submitted: Record<string, unknown> | null = null
    await startOfficialUserFeedbackSend(
      draft({
        locate: {
          surface: 'studio',
          intent: 'reply_dislike',
          diagnosticCode: 'SZ-7UZW-CQ2H-5NW7-52VZ',
          diagnosticCodeIssuedAt: 1796803300663,
          appVersion: '1.0.0',
        },
      }),
      {
        close: () => {},
        yieldForPaint: async () => {},
        hasConsent: () => true,
        submit: async (pack) => {
          submitted = pack as unknown as Record<string, unknown>
          return { id: 'diag_loc' }
        },
        record: (pack) => recordStub(pack),
      },
    )
    assert.equal(submitted?.format, 'pocket-feedback-locate-v1')
    assert.equal(submitted?.diagnosticCode, 'SZ-7UZW-CQ2H-5NW7-52VZ')
    assert.equal('session' in (submitted ?? {}), false)
    assert.equal('images' in (submitted ?? {}), false)
  })

  it('upgrades locate draft to full user-feedback pack with diagnosticCode when user opts in to attach session', async () => {
    let submitted: Record<string, unknown> | null = null
    await startOfficialUserFeedbackSend(
      draft({
        sessionRow: sessionRow(),
        sameAppSessionIds: ['live:app-1'],
        locate: {
          surface: 'studio',
          intent: 'reply_dislike',
          diagnosticCode: 'SZ-7UZW-CQ2H-5NW7-52VZ',
          diagnosticCodeIssuedAt: 1796803300663,
          appVersion: '1.0.0',
        },
      }),
      {
        close: () => {},
        yieldForPaint: async () => {},
        readLlmTrace: async () => null,
        hasConsent: () => true,
        submit: async (pack) => {
          submitted = pack as unknown as Record<string, unknown>
          return { id: 'diag_full' }
        },
        record: (pack) => recordStub(pack),
      },
    )
    assert.equal(submitted?.format, 'pocket-user-feedback-v1')
    assert.equal(submitted?.diagnosticCode, 'SZ-7UZW-CQ2H-5NW7-52VZ')
    assert.equal(submitted?.diagnosticSurface, 'studio')
    assert.equal(submitted?.diagnosticIntent, 'reply_dislike')
    assert.ok(submitted?.session && typeof submitted.session === 'object')
  })
})

describe('official send composer wiring', () => {
  it('keeps supplemental session opt-in off by default in locateMode without hiding the toggle', () => {
    assert.match(
      modal,
      /!locateMode && feedbackSessionAttachStartsOn\(sessionId, appId\)/,
    )
    assert.doesNotMatch(modal, /\{!locateMode \? \(\s*<>/)
  })

  it('does not await pack or intake on the official send path', () => {
    const sendStart = modal.indexOf('const sendOfficial')
    const sendEnd = modal.indexOf('const primary')
    assert.ok(sendStart >= 0 && sendEnd > sendStart)
    const sendOfficial = modal.slice(sendStart, sendEnd)
    assert.match(sendOfficial, /validateFeedbackMessage/)
    assert.match(sendOfficial, /resolveFeedbackSessionPick/)
    assert.match(sendOfficial, /startOfficialUserFeedbackSend/)
    assert.doesNotMatch(sendOfficial, /\bawait\b/)
    assert.doesNotMatch(sendOfficial, /packOrError/)
    assert.doesNotMatch(sendOfficial, /readLlmTraceForInspector/)
    assert.doesNotMatch(sendOfficial, /buildUserFeedbackPack/)
    assert.doesNotMatch(sendOfficial, /cloudSubmitDiagnostic/)
    assert.doesNotMatch(modal, /await cloudSubmitDiagnostic/)
    assert.match(sender, /hooks.close\(\)/)
    assert.match(sender, /yieldForPaint \?\? yieldFeedbackComposerPaint/)
    assert.match(sender, /buildFeedbackSessionSnapshot/)
    assert.match(sender, /readLlmTraceForInspector/)
    assert.match(sender, /cloudSubmitDiagnostic/)
  })
})
