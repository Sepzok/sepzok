import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  PAIR_INBOX_DEFAULT_PREFS,
  PAIR_INBOX_POLL_MS,
  PAIR_INBOX_PREFS_KEY,
  loadPairInboxWatchPrefs,
  notifyPairInboxPublishedIfPair,
  pairInboxIntervalLabelKey,
  parsePairInboxWatchPrefs,
  savePairInboxWatchPrefs,
} from '../web/inboxWatchPrefs.ts'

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
    },
  })
}

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('pair inbox watch prefs', () => {
  it('defaults to on and 45s', () => {
    assert.deepEqual(parsePairInboxWatchPrefs(null), PAIR_INBOX_DEFAULT_PREFS)
    assert.equal(PAIR_INBOX_DEFAULT_PREFS.intervalMs, PAIR_INBOX_POLL_MS)
  })

  it('falls back invalid intervals and treats missing enabled as on', () => {
    assert.deepEqual(parsePairInboxWatchPrefs({ enabled: true, intervalMs: 12 }), {
      enabled: true,
      intervalMs: PAIR_INBOX_POLL_MS,
    })
    assert.equal(parsePairInboxWatchPrefs({ intervalMs: 120_000 }).enabled, true)
    assert.equal(parsePairInboxWatchPrefs({ enabled: false }).enabled, false)
  })

  it('loads and saves through localStorage', () => {
    mockLocalStorage()
    assert.deepEqual(loadPairInboxWatchPrefs(), PAIR_INBOX_DEFAULT_PREFS)
    const saved = savePairInboxWatchPrefs({ enabled: false, intervalMs: 300_000 })
    assert.deepEqual(saved, { enabled: false, intervalMs: 300_000 })
    assert.match(localStorage.getItem(PAIR_INBOX_PREFS_KEY) || '', /300000/)
    assert.deepEqual(loadPairInboxWatchPrefs(), saved)
  })

  it('maps interval ids to copy keys', () => {
    assert.equal(pairInboxIntervalLabelKey(30_000), 'settings.online.pairInbox.interval.30s')
    assert.equal(pairInboxIntervalLabelKey(45_000), 'settings.online.pairInbox.interval.45s')
    assert.equal(pairInboxIntervalLabelKey(12), 'settings.online.pairInbox.interval.45s')
  })

  it('notifies only after publishing a pair shop', () => {
    assert.equal(notifyPairInboxPublishedIfPair('rpc'), false)
    assert.equal(notifyPairInboxPublishedIfPair('room'), false)
    assert.equal(notifyPairInboxPublishedIfPair('pair'), true)
  })
})
