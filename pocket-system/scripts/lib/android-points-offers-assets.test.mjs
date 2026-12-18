import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  POINTS_OFFERS_ABSENT_MARKER,
  POINTS_OFFERS_PATH_MARKER,
  channelShipsPointsOffers,
  collectPointsOffersAssetFailures,
} from './android-points-offers-assets.mjs'

describe('android points offers assets', () => {
  it('only applies when the channel lists points-subscription', () => {
    assert.equal(channelShipsPointsOffers(['points-quota']), false)
    assert.equal(channelShipsPointsOffers(['points-quota', 'points-subscription']), true)
  })

  it('fails when the absent stub ships without the offers path', () => {
    const text = `async function x(){throw Error(\`${POINTS_OFFERS_ABSENT_MARKER}\`)}`
    assert.deepEqual(collectPointsOffersAssetFailures(text, { pluginIds: ['points-subscription'] }), [
      `points-subscription assets missing ${POINTS_OFFERS_PATH_MARKER} — kernel pointsOffers was not aliased to the plugin client`,
      `points-subscription assets still embed Absent stub (${POINTS_OFFERS_ABSENT_MARKER})`,
    ])
  })

  it('passes when the real offers client is present and the stub is gone', () => {
    const text = `cloudGet(\`${POINTS_OFFERS_PATH_MARKER}?platform=android\`)`
    assert.deepEqual(
      collectPointsOffersAssetFailures(text, {
        pluginIds: ['points-subscription'],
        channelId: 'android-cn-sideload',
      }),
      [],
    )
  })

  it('skips channels without the subscription plugin', () => {
    const text = `throw Error(\`${POINTS_OFFERS_ABSENT_MARKER}\`)`
    assert.deepEqual(collectPointsOffersAssetFailures(text, { pluginIds: ['points-quota'] }), [])
  })
})
