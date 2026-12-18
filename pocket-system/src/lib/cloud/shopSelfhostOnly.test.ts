import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isSelfhostCloudBackend,
  isShopSelfhostOnlyError,
  SHOP_SELFHOST_ONLY_CODE,
  SHOP_SELFHOST_ONLY_MESSAGE,
} from './shopSelfhostOnly.ts'

describe('shop selfhost-only gate', () => {
  it('only treats cloud-selfhost backends as shop backends', () => {
    assert.equal(isSelfhostCloudBackend('cloud-selfhost:home'), true)
    assert.equal(isSelfhostCloudBackend('cloud-official'), false)
  })

  it('recognizes the official refuse code', () => {
    assert.equal(isShopSelfhostOnlyError({ code: SHOP_SELFHOST_ONLY_CODE }), true)
    assert.equal(isShopSelfhostOnlyError({ error: SHOP_SELFHOST_ONLY_CODE }), true)
    assert.equal(SHOP_SELFHOST_ONLY_MESSAGE, '店招在已认领的 peer 上，请先登录线上服务')
  })
})
