import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { openStoreCheckout, storeCheckoutAvailable, storeSubscribeVisible } from './storeCheckout.ts'

describe('store checkout gateway', () => {
  it('stays closed until a channel build replaces this module', async () => {
    assert.equal(storeSubscribeVisible(), false)
    assert.equal(await storeCheckoutAvailable(), false)
    const out = await openStoreCheckout()
    assert.equal(out.kind, 'failed')
    if (out.kind === 'failed') {
      assert.equal((out.error as Error).message, 'store checkout unavailable')
    }
    const src = readFileSync(new URL('./storeCheckout.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(src, /StoreKit|BillingClient/)
  })
})
