import assert from 'node:assert/strict'
import { test } from 'node:test'
import { consumeResume, effectivePointsAccount } from './earnTopUpHelpers.ts'
import type { PointsAccount } from './pointsAccount.ts'

const FRESH: PointsAccount = {
  quotaRemaining: 4321,
  quotaBonus: { reward: 300, purchased: 0, nextExpiryAt: 1_900_000_000_000 },
  planExpiresAt: null,
}

function store(initial: boolean) {
  let pending = initial
  return {
    store: {
      peek: () => pending,
      clear: () => {
        pending = false
      },
    },
    get pending() {
      return pending
    },
  }
}

test('after login the resume plays exactly once', () => {
  const s = store(true)
  assert.equal(consumeResume(s.store, true), true)
  assert.equal(consumeResume(s.store, true), false)
  assert.equal(s.pending, false)
})

test('abandoned login: pending resume is cleared and nothing plays', () => {
  const s = store(true)
  assert.equal(consumeResume(s.store, false), false)
  assert.equal(s.pending, false)
  assert.equal(consumeResume(s.store, true), false)
})

test('credited: balance and breakdown come from the same refreshed snapshot', () => {
  const before: PointsAccount = {
    quotaRemaining: 100,
    quotaBonus: { reward: 0, purchased: 0, nextExpiryAt: null },
    planExpiresAt: null,
  }
  const shown = effectivePointsAccount(before, { account: FRESH })
  assert.equal(shown?.quotaRemaining, 4321)
  assert.equal(shown?.quotaBonus.reward, 300)
})

test('a failed read hides the snapshot: no new balance with an old breakdown', () => {
  const before: PointsAccount = { ...FRESH, quotaRemaining: 100 }
  const shown = effectivePointsAccount(before, { account: null })
  assert.equal(shown, null)
})

test('before any credit the initial snapshot is shown', () => {
  assert.equal(effectivePointsAccount(FRESH, null), FRESH)
  assert.equal(effectivePointsAccount(null, null), null)
})