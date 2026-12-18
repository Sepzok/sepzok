import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { IssueRecord } from './issueJournal.ts'
import {
  buildFeedbackJournalIssues,
  buildJournalFeedbackPrefill,
  capFeedbackJournalIssues,
  pruneJournalSelection,
  resolveSingleJournalAppId,
  toggleJournalSelectAll,
  toggleJournalSelection,
} from './journalFeedback.ts'
import {
  USER_FEEDBACK_PACK_MAX_BYTES,
  buildUserFeedbackPack,
  serializeUserFeedbackPack,
} from './userFeedback.ts'
import { startOfficialUserFeedbackSend } from './sendOfficialUserFeedback.ts'

function makeIssue(overrides: Partial<IssueRecord> = {}): IssueRecord {
  return {
    id: overrides.id ?? 'iss-1',
    ts: overrides.ts ?? 1_700_000_000_000,
    kind: overrides.kind ?? 'app_runtime',
    level: overrides.level ?? 'error',
    appId: overrides.appId,
    appName: overrides.appName,
    message: overrides.message ?? 'TypeError: boom',
    stack: overrides.stack,
    formatted: overrides.formatted,
    tags: overrides.tags ?? ['runtime'],
    count: overrides.count ?? 1,
  }
}

describe('journal selection helpers', () => {
  it('supports single and multi toggle', () => {
    let selected: string[] = []
    selected = toggleJournalSelection(selected, 'a')
    assert.deepEqual(selected, ['a'])
    selected = toggleJournalSelection(selected, 'b')
    assert.deepEqual(selected, ['a', 'b'])
    selected = toggleJournalSelection(selected, 'a')
    assert.deepEqual(selected, ['b'])
  })

  it('toggles select-all only for visible rows while preserving hidden selections', () => {
    const selected = toggleJournalSelectAll(['hidden-1', 'v-1'], ['v-1', 'v-2'])
    assert.deepEqual(selected, ['hidden-1', 'v-1', 'v-2'])
    const clearedVisible = toggleJournalSelectAll(selected, ['v-1', 'v-2'])
    assert.deepEqual(clearedVisible, ['hidden-1'])
  })

  it('prunes deleted ids after clear or refresh', () => {
    assert.deepEqual(pruneJournalSelection(['a', 'b', 'c'], ['b']), ['b'])
    assert.deepEqual(pruneJournalSelection(['a'], []), [])
  })

  it('resolves single appId only when every selected row shares it', () => {
    assert.equal(
      resolveSingleJournalAppId([
        makeIssue({ id: '1', appId: 'app-1' }),
        makeIssue({ id: '2', appId: 'app-1' }),
      ]),
      'app-1',
    )
    assert.equal(
      resolveSingleJournalAppId([
        makeIssue({ id: '1', appId: 'app-1' }),
        makeIssue({ id: '2', appId: 'app-2' }),
      ]),
      undefined,
    )
    assert.equal(
      resolveSingleJournalAppId([
        makeIssue({ id: '1', appId: 'app-1' }),
        makeIssue({ id: '2' }),
      ]),
      undefined,
    )
  })
})

describe('journal feedback packing', () => {
  it('redacts secrets and deduplicates issue records', () => {
    const packed = buildFeedbackJournalIssues([
      makeIssue({
        id: '1',
        message: 'Bearer sk-1234567890abcdefghij failed',
      }),
      makeIssue({ id: '1', message: 'duplicate' }),
    ])
    assert.equal(packed.length, 1)
    assert.doesNotMatch(packed[0]!.message, /sk-1234567890/)
  })

  it('caps journalIssues to fit byte budget', () => {
    const huge = Array.from({ length: 12 }, (_, i) =>
      makeIssue({
        id: `iss-${i}`,
        message: 'x'.repeat(1000),
        stack: 'y'.repeat(2000),
      }),
    )
    const built = buildFeedbackJournalIssues(huge)
    const capped = capFeedbackJournalIssues(
      built,
      (next) => JSON.stringify({ journalIssues: next }),
      5_000,
    )
    assert.ok(capped.length > 0 && capped.length < built.length)
  })

  it('builds prefill copy for single and multiple records', () => {
    const t = (key: string, params?: Record<string, string | number>) =>
      `${key}:${JSON.stringify(params ?? {})}`
    const single = buildJournalFeedbackPrefill([makeIssue({ message: 'Crash A' })], t)
    assert.equal(single.category, 'problem')
    assert.match(single.message, /feedbackPrefillSingle/)
    assert.match(single.message, /Crash A/)

    const multi = buildJournalFeedbackPrefill(
      [makeIssue({ id: '1', message: 'Crash A' }), makeIssue({ id: '2', message: 'Crash B' })],
      t,
    )
    assert.match(multi.message, /feedbackPrefillMulti/)
    assert.match(multi.message, /"count":2/)
  })

  it('includes journalIssues in UserFeedbackPack and official send', async () => {
    const journalIssues = buildFeedbackJournalIssues([
      makeIssue({ id: 'iss-1', message: 'Network error' }),
      makeIssue({ id: 'iss-2', message: 'Render error' }),
    ])
    const pack = buildUserFeedbackPack({
      category: 'problem',
      message: '附带 2 条运行记录',
      source: 'journal',
      journalIssues,
    })
    assert.equal(pack.source, 'journal')
    assert.equal(pack.journalIssues?.length, 2)
    assert.ok(
      new TextEncoder().encode(serializeUserFeedbackPack(pack)).length <=
        USER_FEEDBACK_PACK_MAX_BYTES,
    )

    let submitted: unknown = null
    let closed = false
    await startOfficialUserFeedbackSend(
      {
        category: 'problem',
        message: '附带 2 条运行记录',
        source: 'journal',
        imageDataUrls: [],
        journalIssues,
      },
      {
        close: () => {
          closed = true
        },
        yieldForPaint: async () => {},
        hasConsent: () => true,
        submit: async (payload) => {
          submitted = payload
          return { id: 'fb-1' }
        },
        record: () => ({
          id: 'local-1',
          sentAt: Date.now(),
          category: 'problem',
          title: '附带 2 条运行记录',
          message: '附带 2 条运行记录',
          path: 'official',
          source: 'journal',
          imageCount: 0,
        }),
      },
    )
    assert.equal(closed, true)
    assert.equal((submitted as { source?: string; journalIssues?: unknown[] })?.source, 'journal')
    assert.equal(
      (submitted as { journalIssues?: unknown[] })?.journalIssues?.length,
      2,
    )
  })
})
