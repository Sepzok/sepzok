import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AUTO_CHECK_DELAY_MAX_MS,
  AUTO_CHECK_DELAY_MIN_MS,
  AUTO_CHECK_INTERVAL_MS,
  MISSING_URL_BACKOFF_MS,
  applyAutoCheckFailure,
  applyAutoCheckSuccess,
  defaultAutoCheckState,
  isAutoCheckDue,
  pickAutoCheckDelayMs,
  resolveEnabledFromStored,
  stampLastCheckWithBackoff,
} from './autoCheck.ts'

describe('isAutoCheckDue', () => {
  it('false when disabled', () => {
    assert.equal(
      isAutoCheckDue(
        { ...defaultAutoCheckState(), enabled: false, lastAutoCheckAt: 0 },
        Date.now(),
      ),
      false,
    )
  })

  it('true when enabled and never checked', () => {
    assert.equal(
      isAutoCheckDue(
        { ...defaultAutoCheckState(), enabled: true, lastAutoCheckAt: 0 },
        1_000_000,
      ),
      true,
    )
  })

  it('false when within 24h', () => {
    const now = Date.UTC(2026, 7, 4)
    assert.equal(
      isAutoCheckDue(
        {
          ...defaultAutoCheckState(),
          enabled: true,
          lastAutoCheckAt: now - AUTO_CHECK_INTERVAL_MS + 1,
        },
        now,
      ),
      false,
    )
  })

  it('true when interval elapsed', () => {
    const now = Date.UTC(2026, 7, 4)
    assert.equal(
      isAutoCheckDue(
        {
          ...defaultAutoCheckState(),
          enabled: true,
          lastAutoCheckAt: now - AUTO_CHECK_INTERVAL_MS,
        },
        now,
      ),
      true,
    )
  })
})

describe('pickAutoCheckDelayMs', () => {
  it('stays within [30s, 10m]', () => {
    assert.equal(pickAutoCheckDelayMs(() => 0), AUTO_CHECK_DELAY_MIN_MS)
    assert.equal(
      pickAutoCheckDelayMs(() => 0.999999),
      Math.floor(
        AUTO_CHECK_DELAY_MIN_MS +
          0.999999 * (AUTO_CHECK_DELAY_MAX_MS - AUTO_CHECK_DELAY_MIN_MS),
      ),
    )
  })
})

describe('applyAutoCheckSuccess / Failure', () => {
  it('sets badge only when update available', () => {
    const base = {
      ...defaultAutoCheckState(),
      enabled: true,
      lastAutoCheckAt: 1,
    }
    const withUpdate = applyAutoCheckSuccess(
      base,
      {
        updateAvailable: true,
        versionCode: 9,
        versionName: '1.0.8',
      },
      100,
    )
    assert.equal(withUpdate.updateAvailable, true)
    assert.equal(withUpdate.remoteVersionCode, 9)
    assert.equal(withUpdate.lastAutoCheckAt, 100)

    const latest = applyAutoCheckSuccess(
      withUpdate,
      {
        updateAvailable: false,
        versionCode: 8,
        versionName: '1.0.7',
      },
      200,
    )
    assert.equal(latest.updateAvailable, false)
    assert.equal(latest.remoteVersionCode, undefined)
  })

  it('failure does not invent a badge', () => {
    const base = {
      ...defaultAutoCheckState(),
      enabled: true,
      updateAvailable: false,
      lastAutoCheckAt: 1,
    }
    const next = applyAutoCheckFailure(base, 500)
    assert.equal(next.updateAvailable, false)
    assert.equal(next.lastAutoCheckAt, 500)
  })

  it('failure keeps prior badge', () => {
    const base = {
      ...defaultAutoCheckState(),
      enabled: true,
      updateAvailable: true,
      remoteVersionCode: 9,
      lastAutoCheckAt: 1,
    }
    const next = applyAutoCheckFailure(base, 500)
    assert.equal(next.updateAvailable, true)
    assert.equal(next.remoteVersionCode, 9)
  })

  it('failure keeps enabled', () => {
    const base = {
      ...defaultAutoCheckState(),
      enabled: true,
      lastAutoCheckAt: 0,
    }
    const next = applyAutoCheckFailure(base, 500)
    assert.equal(next.enabled, true)
    assert.equal(next.lastAutoCheckAt, 500)
  })
})

describe('stampLastCheckWithBackoff', () => {
  it('makes check due after short backoff, not full 24h', () => {
    const now = Date.UTC(2026, 7, 8, 12)
    const stamped = stampLastCheckWithBackoff(
      defaultAutoCheckState(),
      now,
      MISSING_URL_BACKOFF_MS,
    )
    assert.equal(
      isAutoCheckDue({ ...stamped, enabled: true }, now + MISSING_URL_BACKOFF_MS - 1),
      false,
    )
    assert.equal(
      isAutoCheckDue({ ...stamped, enabled: true }, now + MISSING_URL_BACKOFF_MS),
      true,
    )
  })
})

describe('resolveEnabledFromStored', () => {
  it('honors explicit opt-out', () => {
    const r = resolveEnabledFromStored(
      { enabled: false, optedOutByUser: true },
      '',
    )
    assert.deepEqual(r, { enabled: false, optedOutByUser: true })
  })

  it('restores default on for legacy disabled without URL', () => {
    const r = resolveEnabledFromStored({ enabled: false }, '')
    assert.deepEqual(r, { enabled: true, optedOutByUser: false })
  })

  it('keeps legacy disabled when URL is configured', () => {
    const r = resolveEnabledFromStored(
      { enabled: false },
      'https://example.com/latest.json',
    )
    assert.deepEqual(r, { enabled: false, optedOutByUser: false })
  })

  it('defaults on when enabled absent', () => {
    const r = resolveEnabledFromStored({}, '')
    assert.deepEqual(r, { enabled: true, optedOutByUser: false })
  })
})

describe('defaultAutoCheckState', () => {
  it('defaults enabled', () => {
    const s = defaultAutoCheckState()
    assert.equal(s.enabled, true)
    assert.equal(s.optedOutByUser, false)
    assert.equal(s.updateAvailable, false)
    assert.equal(s.lastAutoCheckAt, 0)
  })
})
