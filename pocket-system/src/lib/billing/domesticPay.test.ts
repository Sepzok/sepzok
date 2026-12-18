import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { domesticPayAvailable, openDomesticPricing } from './domesticPay.ts'

describe('domesticPay gateway', () => {
  it('stays closed when the billing plugin is absent', () => {
    assert.equal(domesticPayAvailable(), false)
    assert.equal(openDomesticPricing('ticket'), false)
    const src = readFileSync(new URL('./domesticPay.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(src, /callPluginByRole/)
    assert.doesNotMatch(src, /billing-domestic/)
  })

  it('does not keep the old bridge methods on the host bridge', () => {
    const bridge = readFileSync(
      new URL(
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt',
        import.meta.url,
      ),
      'utf8',
    )
    assert.doesNotMatch(bridge, /fun domesticPay/)
    assert.doesNotMatch(bridge, /fun domesticCheckout/)
    assert.doesNotMatch(bridge, /fun domesticOpenPricing/)
  })
})
