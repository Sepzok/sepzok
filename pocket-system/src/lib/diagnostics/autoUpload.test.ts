import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  AUTO_UPLOAD_DEDUP_MS,
  AUTO_UPLOAD_MAX_PER_HOUR,
  __resetAutoUploadStateForTests,
  __setAutoUploadDepsForTests,
  isAutoUploadEligibleIssue,
  maybeAutoUploadIssue,
} from './autoUpload.ts'
import {
  __resetCloudUploadLedgerForTests,
  listCloudUploadLedger,
} from './cloudUploadLedger.ts'
import type { IssueRecord } from './issueJournal.ts'
import { isIssuePendingUpload } from './uploadCursor.ts'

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

function sample(overrides: Partial<IssueRecord> = {}): IssueRecord {
  return {
    id: 'issue_1',
    ts: 1,
    kind: 'host',
    level: 'error',
    message: 'boom failed',
    tags: ['process'],
    count: 1,
    ...overrides,
  }
}

beforeEach(() => {
  mockLocalStorage()
  __resetAutoUploadStateForTests()
  __resetCloudUploadLedgerForTests()
  __setAutoUploadDepsForTests(null)
})

afterEach(() => {
  __resetAutoUploadStateForTests()
  __resetCloudUploadLedgerForTests()
  __setAutoUploadDepsForTests(null)
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('isAutoUploadEligibleIssue', () => {
  it('accepts error host / agent / crash', () => {
    assert.equal(isAutoUploadEligibleIssue(sample()), true)
    assert.equal(
      isAutoUploadEligibleIssue(sample({ kind: 'agent_loop', level: 'error' })),
      true,
    )
    assert.equal(
      isAutoUploadEligibleIssue(
        sample({ level: 'warning', tags: ['crash'] }),
      ),
      true,
    )
  })

  it('rejects info, perf, shell_debug, and non-whitelist kinds', () => {
    assert.equal(
      isAutoUploadEligibleIssue(sample({ level: 'info' })),
      false,
    )
    assert.equal(
      isAutoUploadEligibleIssue(sample({ tags: ['perf'] })),
      false,
    )
    assert.equal(
      isAutoUploadEligibleIssue(
        sample({ kind: 'shell', tags: ['shell_debug'] }),
      ),
      false,
    )
    assert.equal(
      isAutoUploadEligibleIssue(sample({ kind: 'remind', level: 'error' })),
      false,
    )
    assert.equal(
      isAutoUploadEligibleIssue(sample({ level: 'warning', tags: [] })),
      false,
    )
  })
})

describe('maybeAutoUploadIssue', () => {
  it('skips when upload gate is off', async () => {
    let calls = 0
    __setAutoUploadDepsForTests({
      canUpload: () => false,
      hasConsent: () => true,
      submit: async () => {
        calls += 1
      },
    })
    maybeAutoUploadIssue(sample())
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(calls, 0)
  })

  it('skips when consent is missing', async () => {
    let calls = 0
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => false,
      submit: async () => {
        calls += 1
      },
    })
    maybeAutoUploadIssue(sample())
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(calls, 0)
  })

  it('skips shell_debug breadcrumbs', async () => {
    let calls = 0
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async () => {
        calls += 1
      },
    })
    maybeAutoUploadIssue(
      sample({
        kind: 'shell',
        message: 'popstate',
        tags: ['shell_debug', 'popstate'],
      }),
    )
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(calls, 0)
  })

  it('skips perf jank rows', async () => {
    let calls = 0
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async () => {
        calls += 1
      },
    })
    maybeAutoUploadIssue(
      sample({
        kind: 'host',
        message: 'host_jank longtask blocked 1s+',
        tags: ['perf', 'jank', 'longtask'],
      }),
    )
    await new Promise((r) => setTimeout(r, 10))
    assert.equal(calls, 0)
  })

  it('submits a pack when gates pass and records ledger', async () => {
    const packs: unknown[] = []
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async (pack) => {
        packs.push(pack)
        return { id: 'diag_cloud_1' }
      },
      now: () => 1_000,
    })
    maybeAutoUploadIssue(sample())
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(packs.length, 1)
    const pack = packs[0] as { format: string; issues: IssueRecord[] }
    assert.equal(pack.format, 'pocket-diagnostic-v1')
    assert.equal(pack.issues.length, 1)
    assert.equal(pack.issues[0]!.message, 'boom failed')
    assert.equal(isIssuePendingUpload(sample()), false)
    const rows = listCloudUploadLedger()
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.channel, 'diagnostic_auto')
    assert.equal(rows[0]?.cloudId, 'diag_cloud_1')
    assert.ok(rows[0]?.categories.includes('errors'))
  })

  it('skips when the issue was already uploaded at this count', async () => {
    let calls = 0
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async () => {
        calls += 1
      },
      now: () => 1_000,
    })
    const row = sample()
    maybeAutoUploadIssue(row)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(calls, 1)
    maybeAutoUploadIssue(row)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(calls, 1)
  })

  it('does not mark uploaded when submit fails', async () => {
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async () => {
        throw new Error('offline')
      },
      now: () => 1_000,
    })
    const row = sample()
    maybeAutoUploadIssue(row)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(isIssuePendingUpload(row), true)
  })

  it('dedups same kind+message within cooldown', async () => {
    let calls = 0
    let now = 10_000
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async () => {
        calls += 1
      },
      now: () => now,
    })
    maybeAutoUploadIssue(sample())
    maybeAutoUploadIssue(sample())
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(calls, 1)

    now += AUTO_UPLOAD_DEDUP_MS + 1
    maybeAutoUploadIssue(sample({ count: 2, ts: 2 }))
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(calls, 2)
  })

  it('caps uploads per hour', async () => {
    let calls = 0
    let now = 100_000
    __setAutoUploadDepsForTests({
      canUpload: () => true,
      hasConsent: () => true,
      submit: async () => {
        calls += 1
      },
      now: () => now,
    })
    for (let i = 0; i < AUTO_UPLOAD_MAX_PER_HOUR + 3; i += 1) {
      maybeAutoUploadIssue(sample({ message: `err-${i}` }))
      now += AUTO_UPLOAD_DEDUP_MS + 1
    }
    await new Promise((r) => setTimeout(r, 40))
    assert.equal(calls, AUTO_UPLOAD_MAX_PER_HOUR)
  })
})
