import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parsePointsOffers } from '../web/lib/pointsOffers.ts'

test('parses plans and primary from offers body', () => {
  const o = parsePointsOffers({
    plans: [
      { id: 'starter', monthlyPoints: 20_000_000 },
      { id: 'pro', monthlyPoints: 60_000_000, hosted: true },
    ],
    primary: 'subscribe',
  })
  assert.equal(o.plans[0].hosted, false)
  assert.equal(o.plans[1].hosted, true)
  assert.equal(o.primary, 'subscribe')
})

test('missing plans throws', () => {
  assert.throws(() => parsePointsOffers({}), /plans/)
})

test('missing or invalid primary throws', () => {
  assert.throws(
    () =>
      parsePointsOffers({
        plans: [{ id: 'starter', monthlyPoints: 1 }],
      }),
    /primary/,
  )
  assert.throws(
    () =>
      parsePointsOffers({
        plans: [{ id: 'starter', monthlyPoints: 1 }],
        primary: 'video',
      }),
    /primary/,
  )
})