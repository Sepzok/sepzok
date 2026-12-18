import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { PointsGateSnapshot } from '../cloud/pointsGate.ts'
import {
  isReplayExemptFromCreateQuota,
  planCreateSendGate,
} from './planCreateSendGate.ts'
import {
  bindCreateReplayApp,
  setReplayChatFacade,
} from './replayChatRegistry.ts'

afterEach(() => {
  setReplayChatFacade(null, false)
})

function snap(
  partial: Partial<PointsGateSnapshot> &
    Pick<PointsGateSnapshot, 'state'>,
): PointsGateSnapshot {
  return {
    remaining: null,
    lastSpend: null,
    action: 'none',
    localReady: false,
    ...partial,
  }
}

describe('planCreateSendGate', () => {
  it('non-official transport never gates', () => {
    assert.deepEqual(
      planCreateSendGate({
        official: false,
        snapshot: snap({ state: 'exhausted', remaining: 0, action: 'getPoints' }),
      }),
      { blocked: false, showNotice: false },
    )
  })

  it('exhausted blocks with notice', () => {
    assert.deepEqual(
      planCreateSendGate({
        official: true,
        snapshot: snap({ state: 'exhausted', remaining: 0, action: 'getPoints' }),
      }),
      { blocked: true, showNotice: true },
    )
  })

  it('low warns but does not block on first create', () => {
    assert.deepEqual(
      planCreateSendGate({
        official: true,
        emptyFirstCreate: true,
        snapshot: snap({
          state: 'low',
          remaining: 100,
          action: 'getPoints',
        }),
      }),
      { blocked: false, showNotice: true },
    )
  })

  it('low does not show notice on iterate rounds', () => {
    assert.deepEqual(
      planCreateSendGate({
        official: true,
        emptyFirstCreate: false,
        snapshot: snap({
          state: 'low',
          remaining: 100,
          action: 'getPoints',
        }),
      }),
      { blocked: false, showNotice: false },
    )
  })

  it('ok and unknown never gate', () => {
    assert.deepEqual(
      planCreateSendGate({
        official: true,
        snapshot: snap({ state: 'ok', remaining: 1_000_000 }),
      }),
      { blocked: false, showNotice: false },
    )
    assert.deepEqual(
      planCreateSendGate({
        official: true,
        snapshot: snap({ state: 'unknown' }),
      }),
      { blocked: false, showNotice: false },
    )
  })

  it('loggedOut with local ready does not block on official', () => {
    assert.deepEqual(
      planCreateSendGate({
        official: true,
        snapshot: snap({ state: 'loggedOut', action: 'none', localReady: true }),
      }),
      { blocked: false, showNotice: false },
    )
  })

  it('loggedOut needing login blocks', () => {
    assert.deepEqual(
      planCreateSendGate({
        official: true,
        snapshot: snap({ state: 'loggedOut', action: 'login' }),
      }),
      { blocked: true, showNotice: true },
    )
  })

  it('replay-bound app is exempt from quota/login gate and re-blocks once cleared (negative)', () => {
    const app = { id: 'promo-app', productRemixReplayId: 'promo-s3-ledger' }
    assert.equal(isReplayExemptFromCreateQuota(app), true)
    assert.deepEqual(
      planCreateSendGate({
        official: !isReplayExemptFromCreateQuota(app),
        snapshot: snap({ state: 'exhausted', remaining: 0, action: 'getPoints' }),
      }),
      { blocked: false, showNotice: false },
    )
    assert.deepEqual(
      planCreateSendGate({
        official: !isReplayExemptFromCreateQuota(app),
        snapshot: snap({ state: 'loggedOut', action: 'login' }),
      }),
      { blocked: false, showNotice: false },
    )

    // Bound in registry without productRemixReplayId still exempts ONLY that app.
    setReplayChatFacade({} as never, true, { kind: 'lab' })
    bindCreateReplayApp('bound-app')
    assert.equal(isReplayExemptFromCreateQuota({ id: 'bound-app' }), true)
    assert.equal(isReplayExemptFromCreateQuota({ id: 'other-app' }), false)

    // Negative: once cleared and uninstalled, official zero-quota / loggedOut blocks again.
    setReplayChatFacade(null, false)
    const plain = { id: 'promo-app' }
    assert.equal(isReplayExemptFromCreateQuota(plain), false)
    assert.deepEqual(
      planCreateSendGate({
        official: !isReplayExemptFromCreateQuota(plain),
        snapshot: snap({ state: 'exhausted', remaining: 0, action: 'getPoints' }),
      }),
      { blocked: true, showNotice: true },
    )
  })
})