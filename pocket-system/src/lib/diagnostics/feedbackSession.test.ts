import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import type { SessionInspectorRow } from '../llm/sessionInspector.ts'
import {
  USER_FEEDBACK_FORMAT,
  USER_FEEDBACK_PACK_MAX_BYTES,
  buildUserFeedbackPack,
  serializeUserFeedbackPack,
} from './userFeedback.ts'
import {
  buildFeedbackSessionSnapshot,
  capFeedbackSessionMessages,
  feedbackLockedAppId,
  feedbackSessionAttachStartsOn,
  feedbackSessionPickerManual,
  pickFeedbackSessionRowForApp,
  resolveFeedbackSessionForPack,
  resolveFeedbackSessionPick,
} from './feedbackSession.ts'

const src = readFileSync(new URL('./feedbackSession.ts', import.meta.url), 'utf8')
const userFeedback = readFileSync(new URL('./userFeedback.ts', import.meta.url), 'utf8')
const modal = readFileSync(
  new URL('../../components/UserFeedbackModal.tsx', import.meta.url),
  'utf8',
)

function currentStudioRow(): SessionInspectorRow {
  return {
    id: 'live:app-1',
    title: '海报',
    appId: 'app-1',
    appName: '海报',
    appDeleted: false,
    source: 'studio',
    status: 'current',
    messageCount: 2,
    errorCount: 0,
    updatedAt: 2,
    createdAt: 1,
    excerpt: '做一张海报 token=sk-secretvalue',
    messages: [
      { role: 'user', kind: 'chat', content: '做一张海报 token=sk-secretvalue' },
      { role: 'assistant', kind: 'assistant', content: '先看版面' },
    ],
    diagnostics: { errors: [], taskBrief: '海报' },
    taskBrief: '海报',
  }
}

function archivedHarnessRow(): SessionInspectorRow {
  return {
    id: 'harness-9',
    title: '旧对话',
    appId: 'app-2',
    appName: '旧对话',
    appDeleted: false,
    source: 'studio',
    status: 'archived',
    messageCount: 2,
    errorCount: 0,
    updatedAt: 20,
    createdAt: 10,
    excerpt: '改图标',
    messages: [
      { role: 'user', kind: 'chat', content: '改图标' },
      {
        role: 'tool',
        kind: 'tool',
        content: '已写入 index.html',
        detail: '工具 write_file\n<!doctype html><html>secret dump</html>',
      },
    ],
    diagnostics: {
      errors: [
        {
          at: 11,
          source: 'tool',
          toolName: 'write_file',
          text: '写入失败',
          raw: '工具 write_file\n<!doctype html><html>secret dump</html>',
        },
      ],
    },
  }
}

describe('feedbackSession snapshot', () => {
  it('does not reuse session-stats consent gating', () => {
    assert.doesNotMatch(src, /sessionStats/)
    assert.doesNotMatch(src, /canIncludeSessionContent/)
    assert.doesNotMatch(src, /buildSessionStatPayload/)
    assert.doesNotMatch(src, /reportSessionStat/)
    assert.doesNotMatch(userFeedback, /buildSessionStatPayload/)
    assert.doesNotMatch(userFeedback, /canIncludeSessionContent/)
    assert.match(modal, /resolveFeedbackSessionPick/)
    assert.match(modal, /buildFeedbackSessionSnapshot|resolveFeedbackSessionForPack/)
    assert.match(modal, /formatInspectorSessionTitle/)
    assert.match(modal, /sessionPickerTitle/)
    assert.doesNotMatch(modal, /buildSessionStatPayload/)
    assert.doesNotMatch(modal, /setSessionDetailsEnabled/)
    assert.doesNotMatch(modal, /cloudGrantSessionDetailsConsent/)
    assert.doesNotMatch(modal, /reportSessionStat/)
  })

  it('includes redacted messages for a current Studio session', () => {
    const snap = buildFeedbackSessionSnapshot(currentStudioRow())
    assert.equal(snap.sessionId, 'live:app-1')
    assert.equal(snap.status, 'current')
    assert.equal(snap.source, 'studio')
    assert.equal(snap.messages?.length, 2)
    assert.match(snap.messages?.[0]?.content || '', /\[REDACTED\]/)
    assert.doesNotMatch(snap.messages?.[0]?.content || '', /sk-secretvalue/)
    assert.equal(snap.taskBrief, '海报')
  })

  it('includes archived harness messages and drops write_file dumps', () => {
    const snap = buildFeedbackSessionSnapshot(archivedHarnessRow())
    assert.equal(snap.sessionId, 'harness-9')
    assert.equal(snap.status, 'archived')
    assert.equal(snap.messages?.length, 2)
    assert.equal(snap.messages?.[1]?.content, '已写入 index.html')
    assert.equal(snap.messages?.[1]?.detail, undefined)
    assert.equal(snap.diagnostics?.errors[0]?.text, '写入失败')
    assert.equal(snap.diagnostics?.errors[0]?.raw, undefined)
  })

  it('resolves attach only when the user picked a live row', () => {
    assert.equal(feedbackSessionAttachStartsOn(undefined), false)
    assert.equal(feedbackSessionAttachStartsOn(''), false)
    assert.equal(feedbackSessionAttachStartsOn('live:app-1'), true)
    assert.equal(feedbackSessionAttachStartsOn(undefined, 'app-1'), true)
    assert.equal(feedbackLockedAppId('app-9'), 'app-9')
    assert.equal(feedbackLockedAppId(undefined, 'live:app-9'), 'app-9')
    assert.equal(feedbackLockedAppId(undefined, 'harness-9'), '')
    assert.equal(feedbackSessionPickerManual(''), true)
    assert.equal(feedbackSessionPickerManual('app-1'), false)
    assert.deepEqual(
      resolveFeedbackSessionForPack({
        attach: false,
        selectedId: 'live:app-1',
        rows: [currentStudioRow()],
      }),
      { ok: true },
    )
    assert.deepEqual(
      resolveFeedbackSessionForPack({
        attach: true,
        selectedId: null,
        rows: [currentStudioRow()],
      }),
      { ok: false, error: 'needPick' },
    )
    assert.deepEqual(
      resolveFeedbackSessionForPack({
        attach: true,
        selectedId: 'gone',
        rows: [currentStudioRow()],
      }),
      { ok: false, error: 'missing' },
    )
    const picked = resolveFeedbackSessionForPack({
      attach: true,
      selectedId: 'harness-9',
      rows: [archivedHarnessRow()],
    })
    assert.equal(picked.ok, true)
    if (picked.ok) {
      assert.equal(picked.session?.sessionId, 'harness-9')
      assert.ok((picked.session?.messages?.length || 0) >= 1)
    }
    const rowOnly = resolveFeedbackSessionPick({
      attach: true,
      selectedId: 'live:app-1',
      rows: [currentStudioRow()],
    })
    assert.equal(rowOnly.ok, true)
    if (rowOnly.ok) {
      assert.equal(rowOnly.row?.id, 'live:app-1')
      assert.match(rowOnly.row?.excerpt || '', /sk-secretvalue/)
    }
  })

  it('auto-picks the current app session when appId is locked', () => {
    const archived = archivedHarnessRow()
    const current = currentStudioRow()
    const rows = [archived, current]
    assert.equal(
      pickFeedbackSessionRowForApp(rows, 'app-1')?.id,
      'live:app-1',
    )
    assert.equal(
      pickFeedbackSessionRowForApp(rows, 'app-2', 'harness-9')?.id,
      'harness-9',
    )
    const auto = resolveFeedbackSessionPick({
      attach: true,
      selectedId: '',
      rows,
      appId: 'app-1',
    })
    assert.equal(auto.ok, true)
    if (auto.ok) assert.equal(auto.row?.id, 'live:app-1')
    assert.deepEqual(
      resolveFeedbackSessionPick({
        attach: true,
        selectedId: '',
        rows,
        appId: 'missing-app',
      }),
      { ok: false, error: 'missing' },
    )
    assert.match(modal, /feedbackSessionPickerManual/)
    assert.match(modal, /pickFeedbackSessionRowForApp/)
    assert.match(modal, /manualSessionPicker \? \(/)
    const listAt = modal.indexOf('user-feedback-session-list')
    const manualAt = modal.indexOf('manualSessionPicker')
    assert.ok(listAt > 0 && manualAt > 0 && listAt > manualAt)
  })

  it('truncates oldest session turns before dropping images', () => {
    const hugeTurns = Array.from({ length: 80 }, (_, i) => ({
      role: 'assistant',
      kind: 'assistant',
      content: `turn-${i}-${'X'.repeat(8_000)}`,
    }))
    const snap = capFeedbackSessionMessages(
      {
        sessionId: 'live:app-1',
        appId: 'app-1',
        appName: '海报',
        source: 'studio',
        status: 'current',
        messageCount: hugeTurns.length,
        startedAt: 1,
        endedAt: 2,
        messages: hugeTurns,
      },
      (next) => JSON.stringify(next),
      20_000,
    )
    assert.equal(snap.truncated, true)
    assert.ok((snap.messages?.length || 0) < hugeTurns.length)
    assert.ok((snap.messages?.length || 0) > 0)

    const image = `data:image/jpeg;base64,${'A'.repeat(80)}`
    const pack = buildUserFeedbackPack({
      category: 'problem',
      message: '卡住了',
      source: 'session',
      imageDataUrls: [image],
      session: {
        sessionId: 'live:app-1',
        appId: 'app-1',
        appName: '海报',
        source: 'studio',
        status: 'current',
        messageCount: hugeTurns.length,
        startedAt: 1,
        endedAt: 2,
        messages: hugeTurns,
      },
    })
    assert.equal(pack.images.length, 1)
    assert.equal(pack.session?.truncated, true)
    assert.ok((pack.session?.messages?.length || 0) < hugeTurns.length)
    assert.ok(
      new TextEncoder().encode(serializeUserFeedbackPack(pack)).length <=
        USER_FEEDBACK_PACK_MAX_BYTES,
    )
    assert.equal(pack.format, USER_FEEDBACK_FORMAT)
  })
})
