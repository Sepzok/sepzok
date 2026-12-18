import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  __resetIssueJournalMemoryForTests,
  clearIssueJournal,
  freshRuntimeErrorPayloads,
  isRoutineShellDebugBreadcrumb,
  isShellDebugJournalPhase,
  issueJournalCount,
  issueJournalStorageBytes,
  listIssues,
  normalizeIssueLevel,
  recordIssue,
  recordPreviewRuntimeErrors,
  runtimeErrorFingerprint,
  subscribeIssueJournal,
} from './issueJournal.ts'
import { markIssuesUploaded } from './uploadCursor.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

afterEach(() => {
  __resetIssueJournalMemoryForTests()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('issueJournal', () => {
  it('classifies routine nav breadcrumbs vs journaled shell phases', () => {
    assert.equal(isShellDebugJournalPhase('popstate'), false)
    assert.equal(isShellDebugJournalPhase('orientation_fail'), true)
    assert.equal(
      isRoutineShellDebugBreadcrumb({
        id: 'a',
        ts: 1,
        kind: 'shell',
        level: 'debug',
        message: 'popstate',
        tags: ['shell_debug', 'popstate'],
        count: 1,
      }),
      true,
    )
    assert.equal(
      isRoutineShellDebugBreadcrumb({
        id: 'b',
        ts: 1,
        kind: 'shell',
        level: 'error',
        message: 'studio_blank',
        tags: ['shell_debug', 'studio_blank'],
        count: 1,
      }),
      false,
    )
  })

  it('merges identical fingerprints and bumps count / moves to end', () => {
    mockLocalStorage()
    clearIssueJournal()
    const first = recordIssue({
      kind: 'host',
      appId: 'app-a',
      appName: 'A',
      message: 'boom failed',
      stack: 'Error: boom\n    at answer (about:srcdoc:1:1)',
      tags: ['host'],
      ts: 1000,
    })
    recordIssue({
      kind: 'preview_runtime',
      appId: 'other',
      message: 'unrelated',
      ts: 2000,
    })
    const merged = recordIssue({
      kind: 'host',
      appId: 'app-a',
      appName: 'A-updated',
      message: 'boom failed',
      stack: 'Error: boom\n    at answer (about:srcdoc:2:2)',
      formatted: 'latest formatted',
      tags: ['host', 'retry'],
      ts: 3000,
    })

    assert.equal(merged.id, first.id)
    assert.equal(merged.count, 2)
    assert.equal(merged.ts, 3000)
    assert.equal(merged.appName, 'A-updated')
    assert.equal(merged.formatted, 'latest formatted')
    assert.deepEqual(merged.tags, ['host', 'retry'])
    assert.match(merged.stack || '', /at answer/)

    const all = listIssues()
    assert.equal(all.length, 2)
    assert.equal(all[all.length - 1]!.id, first.id)
    assert.equal(all[all.length - 1]!.count, 2)
    assert.equal(issueJournalCount(), 2)
  })

  it('does not merge different appId, message, or kind', () => {
    mockLocalStorage()
    clearIssueJournal()
    const stack = 'Error: x\n    at foo (file.js:1:1)'
    recordIssue({
      kind: 'host',
      appId: 'app-a',
      message: 'same message',
      stack,
      ts: 1,
    })
    recordIssue({
      kind: 'host',
      appId: 'app-b',
      message: 'same message',
      stack,
      ts: 2,
    })
    recordIssue({
      kind: 'host',
      appId: 'app-a',
      message: 'different message',
      stack,
      ts: 3,
    })
    recordIssue({
      kind: 'gateway',
      appId: 'app-a',
      message: 'same message',
      stack,
      ts: 4,
    })
    assert.equal(listIssues().length, 4)
    assert.ok(listIssues().every((i) => i.count === 1))
  })

  it('keeps more than 100 distinct rows without trimming', () => {
    mockLocalStorage()
    clearIssueJournal()
    for (let i = 0; i < 120; i += 1) {
      recordIssue({
        kind: 'host',
        message: `unique-${i}`,
        ts: i + 1,
      })
    }
    assert.equal(listIssues().length, 120)
    assert.equal(issueJournalCount(), 120)
  })

  it('clearIssueJournal empties storage', () => {
    mockLocalStorage()
    const row = recordIssue({ kind: 'host', message: 'one' })
    markIssuesUploaded([row])
    assert.equal(issueJournalCount(), 1)
    assert.ok(issueJournalStorageBytes() > 0)
    assert.ok(localStorage.getItem('sepzok.diagnostics.uploaded.v1'))
    clearIssueJournal()
    assert.equal(issueJournalCount(), 0)
    assert.equal(issueJournalStorageBytes(), 0)
    assert.deepEqual(listIssues(), [])
    assert.equal(localStorage.getItem('sepzok.diagnostics.uploaded.v1'), null)
  })

  it('recordIssue soft-fails when setItem throws (still returns record)', () => {
    mockLocalStorage()
    clearIssueJournal()
    const store = globalThis.localStorage
    store.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    const rec = recordIssue({ kind: 'host', message: 'still ok' })
    assert.equal(rec.message, 'still ok')
    assert.equal(rec.count, 1)
    assert.equal(listIssues().length, 1)
    assert.equal(listIssues()[0]!.message, 'still ok')
  })

  it('keeps all rows in memory when every persist fails', () => {
    mockLocalStorage()
    clearIssueJournal()
    let notified = 0
    const unsub = subscribeIssueJournal(() => {
      notified += 1
    })
    const store = globalThis.localStorage
    store.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    recordIssue({ kind: 'agent_loop', message: 'first fail', tags: ['agent'] })
    recordIssue({ kind: 'agent_loop', message: 'second fail', tags: ['agent'] })
    unsub()
    const all = listIssues()
    assert.equal(all.length, 2)
    assert.deepEqual(
      all.map((row) => row.message),
      ['first fail', 'second fail'],
    )
    assert.ok(issueJournalStorageBytes() > 0)
    assert.ok(notified >= 1)
  })

  it('evicts oldest rows until persist succeeds', () => {
    mockLocalStorage()
    clearIssueJournal()
    const store = globalThis.localStorage
    const innerSet = store.setItem.bind(store)
    store.setItem = (key: string, value: string) => {
      const parsed = JSON.parse(String(value)) as unknown
      if (Array.isArray(parsed) && parsed.length > 1) {
        throw new Error('QuotaExceededError')
      }
      innerSet(key, value)
    }
    recordIssue({ kind: 'host', message: 'old-row', ts: 1 })
    recordIssue({
      kind: 'agent_loop',
      message: 'new-row',
      tags: ['agent'],
      ts: 2,
    })
    const all = listIssues()
    assert.equal(all.length, 1)
    assert.equal(all[0]!.message, 'new-row')
  })

  it('does not persist a newly recorded routine shell_debug breadcrumb', () => {
    mockLocalStorage()
    clearIssueJournal()
    const rec = recordIssue({
      kind: 'shell',
      message: 'popstate',
      tags: ['shell_debug', 'popstate'],
    })
    assert.equal(rec.message, 'popstate')
    assert.equal(listIssues().length, 0)
    assert.equal(issueJournalCount(), 0)
  })

  it('drops stored routine shell_debug breadcrumbs on read', () => {
    mockLocalStorage({
      'sepzok.diagnostics.journal.v1': JSON.stringify([
        {
          id: 'issue_nav_1',
          ts: 1,
          kind: 'shell',
          message: 'popstate',
          tags: ['shell_debug', 'popstate'],
          count: 4,
        },
        {
          id: 'issue_nav_2',
          ts: 2,
          kind: 'shell',
          message: 'open_run',
          tags: ['shell_debug', 'open_run'],
          count: 1,
        },
        {
          id: 'issue_fail',
          ts: 3,
          kind: 'shell',
          message: 'orientation_fail: native reject',
          tags: ['shell_debug', 'orientation_fail'],
          count: 1,
        },
        {
          id: 'issue_crash',
          ts: 4,
          kind: 'shell',
          message: '前台异常退出：未捕获',
          tags: ['crash', 'dirty_exit'],
          count: 1,
        },
        {
          id: 'issue_host',
          ts: 5,
          kind: 'host',
          message: 'real host error',
          tags: ['host'],
          count: 1,
        },
      ]),
    })
    const all = listIssues()
    assert.equal(all.length, 3)
    assert.deepEqual(
      all.map((row) => row.id),
      ['issue_fail', 'issue_crash', 'issue_host'],
    )
    assert.equal(issueJournalCount(), 3)
    const stored = JSON.parse(
      localStorage.getItem('sepzok.diagnostics.journal.v1') || '[]',
    ) as Array<{ id: string }>
    assert.deepEqual(
      stored.map((row) => row.id),
      ['issue_fail', 'issue_crash', 'issue_host'],
    )
  })

  it('normalizes missing count on legacy rows to 1', () => {
    mockLocalStorage({
      'sepzok.diagnostics.journal.v1': JSON.stringify([
        {
          id: 'issue_legacy',
          ts: 9,
          kind: 'host',
          message: 'old',
          tags: [],
        },
      ]),
    })
    const [legacy] = listIssues()
    assert.ok(legacy)
    assert.equal(legacy.count, 1)
    const again = recordIssue({
      kind: 'host',
      message: 'old',
      ts: 10,
    })
    assert.equal(again.id, 'issue_legacy')
    assert.equal(again.count, 2)
    assert.equal(legacy.level, 'error')
  })

  it('normalizes missing level on legacy rows to error', () => {
    mockLocalStorage({
      'sepzok.diagnostics.journal.v1': JSON.stringify([
        {
          id: 'issue_nolevel',
          ts: 9,
          kind: 'host',
          message: 'old',
          tags: [],
        },
      ]),
    })
    const [legacy] = listIssues()
    assert.equal(legacy?.level, 'error')
  })

  it('filters by level and does not merge different levels', () => {
    mockLocalStorage()
    clearIssueJournal()
    recordIssue({ kind: 'host', level: 'warning', message: 'same' })
    recordIssue({ kind: 'host', level: 'error', message: 'same' })
    assert.equal(listIssues().length, 2)
    assert.equal(listIssues({ level: 'warning' }).length, 1)
    assert.equal(listIssues({ level: 'error' })[0]!.level, 'error')
  })

  it('maps engine letters to journal levels', () => {
    assert.equal(normalizeIssueLevel('d'), 'debug')
    assert.equal(normalizeIssueLevel('i'), 'info')
    assert.equal(normalizeIssueLevel('w'), 'warning')
    assert.equal(normalizeIssueLevel('e'), 'error')
    assert.equal(normalizeIssueLevel('nope'), 'error')
    assert.equal(normalizeIssueLevel('nope', 'info'), 'info')
  })
})

describe('recordPreviewRuntimeErrors', () => {
  it('records console.error rows from light apps with a console tag', () => {
    mockLocalStorage()
    clearIssueJournal()
    recordPreviewRuntimeErrors(
      [
        { type: 'console', message: 'failed to load remote: https://x/a.js' },
        { type: 'resource', message: '加载失败: img https://x/b.png' },
      ],
      {
        kind: 'app_runtime',
        appId: 'app-x',
        appName: 'X',
        autoUpload: false,
      },
    )
    const all = listIssues({ kind: 'app_runtime' })
    assert.equal(all.length, 1)
    assert.equal(all[0]!.appId, 'app-x')
    assert.match(all[0]!.formatted || '', /\[console\] failed to load remote/)
    assert.match(all[0]!.formatted || '', /\[resource\] 加载失败: img/)
    assert.ok(all[0]!.tags.includes('console'))
    assert.equal(all[0]!.level, 'error')
  })

  it('prefers the first serious error as the journal message', () => {
    mockLocalStorage()
    clearIssueJournal()
    recordPreviewRuntimeErrors(
      [
        { type: 'console', message: 'noise line' },
        { type: 'error', message: 'TypeError: boom', stack: 'Error: boom\n    at f (x:1:1)' },
      ],
      { autoUpload: false },
    )
    const row = listIssues()[0]!
    assert.equal(row.message, 'TypeError: boom')
    assert.ok(row.tags.includes('console'))
  })

  it('journals console-only preview rows as warning', () => {
    mockLocalStorage()
    clearIssueJournal()
    recordPreviewRuntimeErrors(
      [{ type: 'console', message: 'warn from app' }],
      { autoUpload: false },
    )
    assert.equal(listIssues()[0]!.level, 'warning')
  })

  it('skips entries without a message', () => {
    mockLocalStorage()
    clearIssueJournal()
    recordPreviewRuntimeErrors(
      [{ type: 'console', message: '' }],
      { autoUpload: false },
    )
    assert.equal(issueJournalCount(), 0)
  })
})

describe('runtime error dedup helpers', () => {
  it('fingerprints include scope, type, message, source and stack frame', () => {
    const a = runtimeErrorFingerprint(
      { type: 'console', message: 'x', source: 's', lineno: 3 },
      'app:1',
    )
    const b = runtimeErrorFingerprint(
      { type: 'console', message: 'x', source: 's', lineno: 3 },
      'app:2',
    )
    const c = runtimeErrorFingerprint(
      { type: 'error', message: 'x', source: 's', lineno: 3 },
      'app:1',
    )
    assert.notEqual(a, b)
    assert.notEqual(a, c)
    assert.equal(
      runtimeErrorFingerprint(
        { type: 'console', message: 'x', source: 's', lineno: 3 },
        'app:1',
      ),
      a,
    )
  })

  it('drops already-seen entries and keeps fresh ones', () => {
    const seen = new Set<string>()
    const first = freshRuntimeErrorPayloads(
      seen,
      [{ type: 'console', message: 'dup' }],
      'app:1',
    )
    assert.equal(first.length, 1)
    const second = freshRuntimeErrorPayloads(
      seen,
      [
        { type: 'console', message: 'dup' },
        { type: 'error', message: 'new boom' },
      ],
      'app:1',
    )
    assert.equal(second.length, 1)
    assert.equal(second[0]!.message, 'new boom')
  })
})
