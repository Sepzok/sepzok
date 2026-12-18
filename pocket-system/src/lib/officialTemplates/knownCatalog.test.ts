import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  knownOfficialCatalogVersion,
  officialCatalogVersionEpoch,
  rememberOfficialCatalogVersion,
  resetOfficialCatalogVersionsForTest,
  subscribeOfficialCatalogVersions,
} from './knownCatalog.ts'

describe('known official catalog versions', () => {
  it('remembers a live version and notifies subscribers once per change', () => {
    resetOfficialCatalogVersionsForTest()
    let ticks = 0
    const stop = subscribeOfficialCatalogVersions(() => {
      ticks += 1
    })
    const before = officialCatalogVersionEpoch()
    rememberOfficialCatalogVersion('weixin-chat', '1.4.0')
    assert.equal(knownOfficialCatalogVersion('weixin-chat'), '1.4.0')
    assert.equal(officialCatalogVersionEpoch(), before + 1)
    rememberOfficialCatalogVersion('weixin-chat', '1.4.0')
    assert.equal(officialCatalogVersionEpoch(), before + 1)
    rememberOfficialCatalogVersion('  weixin-chat  ', '1.5.0')
    assert.equal(knownOfficialCatalogVersion('weixin-chat'), '1.5.0')
    assert.equal(officialCatalogVersionEpoch(), before + 2)
    assert.ok(ticks >= 2)
    stop()
  })
})
