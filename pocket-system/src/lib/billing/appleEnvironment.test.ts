import assert from 'node:assert/strict'
import { it } from 'node:test'
import { appleEnvironment } from './appleEnvironment.ts'

function host(value: unknown, ok = true) {
  const target = new EventTarget()
  const bridge = {
    storePurchaseProducts(token: string, products: string[], id: string) {
      assert.equal(this, bridge)
      assert.equal(token, 'test')
      assert.deepEqual(products, [])
      for (const request of ['unrelated', id]) {
        const detail = { catalogRequest: request, ok, phase: 'products', environment: request === id ? value : 'Production' }
        target.dispatchEvent(new CustomEvent('sepzok-store-purchase', { detail }))
      }
      return '1'
    },
  }
  return Object.assign(target, { SepzokIos: bridge, __sepzokHostBridgeToken: 'test', setTimeout, clearTimeout }) as unknown as Window
}

it('requires the matching verified store environment in either channel', async () => {
  for (const mode of ['Sandbox', 'Production']) assert.equal(await appleEnvironment(host(mode)), mode)
  for (const mode of ['Xcode', '', undefined, null]) await assert.rejects(appleEnvironment(host(mode)))
  await assert.rejects(appleEnvironment(host('Production', false)))
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(appleEnvironment(host('Sandbox'), controller.signal))
})
