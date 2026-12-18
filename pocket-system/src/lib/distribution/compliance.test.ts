import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { getCompliance, legalPackId, youthModeEnabled } from './compliance.ts'
import {
  resetYouthAdsVerifyOverrideForTests,
  setYouthAdsVerifyOverride,
} from './youthAdsVerifyOverride.ts'

afterEach(() => {
  installChannelSlot(null)
  resetYouthAdsVerifyOverrideForTests()
})

describe('compliance slots', () => {
  it('reads the legal pack and billing flags from the channel slot', () => {
    installChannelSlot({
      legalPack: 'zh-CN',
      profileId: 'channel-a',
      commercialCompliance: {
        youthMode: true,
        billing: { domestic: true, iap: false },
        push: { domesticOem: true, fcm: false },
      },
    })
    const snapshot = getCompliance()
    assert.equal(snapshot.legalPack, 'zh-CN')
    assert.equal(snapshot.channelId, 'channel-a')
    assert.equal(snapshot.billing.domestic, true)
    assert.equal(snapshot.billing.iap, false)
    assert.equal(snapshot.push.domesticOem, true)
    assert.equal(snapshot.push.fcm, false)
    assert.equal(snapshot.youthMode, true)
    assert.equal(legalPackId(), 'zh-CN')
  })

  it('reads an English pack and the other billing flags', () => {
    installChannelSlot({
      legalPack: 'en',
      commercialCompliance: {
        billing: { domestic: false, iap: true },
        push: { domesticOem: false, fcm: true },
      },
    })
    const snapshot = getCompliance()
    assert.equal(legalPackId(), 'en')
    assert.equal(snapshot.billing.iap, true)
    assert.equal(snapshot.push.fcm, true)
    assert.equal(snapshot.push.domesticOem, false)
  })

  it('youthModeEnabled respects dev ads override but getCompliance stays channel truth', () => {
    installChannelSlot({
      legalPack: 'zh-CN',
      profileId: 'channel-cn',
      commercialCompliance: { youthMode: true },
    })
    assert.equal(youthModeEnabled(), true)
    assert.equal(getCompliance().youthMode, true)
    assert.equal(
      setYouthAdsVerifyOverride(true, { viteDev: true, emuNativeEnabled: false }),
      'ok',
    )
    assert.equal(youthModeEnabled(), false)
    assert.equal(getCompliance().youthMode, true)
  })
})