import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isQuotaSheetUnauthorized,
  resolveQuotaSheetAuth,
} from './quotaSheetAuth.ts'

describe('resolveQuotaSheetAuth', () => {
  it('is guest without a token', () => {
    assert.equal(resolveQuotaSheetAuth({ hasToken: false, me: null }), 'guest')
    assert.equal(resolveQuotaSheetAuth({ hasToken: false, me: { id: 'x' } }), 'guest')
  })

  it('is live only when getMe returned an account', () => {
    assert.equal(resolveQuotaSheetAuth({ hasToken: true, me: { id: 'u1' } }), 'live')
  })

  it('is expired when prefs still hold a token but getMe returned null', () => {
    assert.equal(resolveQuotaSheetAuth({ hasToken: true, me: null }), 'expired')
  })
})

describe('isQuotaSheetUnauthorized', () => {
  it('matches 401 / unauthorized from CloudApiError-shaped values', () => {
    assert.equal(isQuotaSheetUnauthorized({ status: 401, code: 'unauthorized' }), true)
    assert.equal(isQuotaSheetUnauthorized({ status: 401 }), true)
    assert.equal(isQuotaSheetUnauthorized({ code: 'unauthorized' }), true)
    assert.equal(isQuotaSheetUnauthorized({ status: 500 }), false)
    assert.equal(isQuotaSheetUnauthorized(new Error('network')), false)
    assert.equal(isQuotaSheetUnauthorized(null), false)
  })
})
