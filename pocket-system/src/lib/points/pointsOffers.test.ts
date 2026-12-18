import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fetchPointsOffers, parsePointsOffers } from './pointsOffers.ts'

test('parsePointsOffers is unavailable without points-subscription', () => {
  assert.throws(
    () =>
      parsePointsOffers({
        plans: [{ id: 'starter', monthlyPoints: 1 }],
        primary: 'ads',
      }),
    /points subscription plugin/,
  )
})

test('fetchPointsOffers is unavailable without points-subscription', async () => {
  await assert.rejects(() => fetchPointsOffers('web'), /points subscription plugin/)
})