import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveAigcProviderCodeForBake } from './aigc-shipping-provider-code.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
describe('community provider identity', () => {
  it('does not impersonate a provider by default', () => {
    assert.equal(resolveAigcProviderCodeForBake({}), '')
    assert.equal(
      resolveAigcProviderCodeForBake({ VITE_AIGC_PROVIDER_CODE: '001191234567890123456710001' }),
      '001191234567890123456710001',
    )
  })

  it('resolve fails on invalid env instead of substituting', () => {
    assert.throws(
      () => resolveAigcProviderCodeForBake({ VITE_AIGC_PROVIDER_CODE: 'too-short' }),
      /27 位/,
    )
  })

  it('vite.config bakes VITE_AIGC_PROVIDER_CODE through the shipping resolver', () => {
    const vite = readFileSync(join(root, 'vite.config.ts'), 'utf8')
    assert.match(vite, /resolveAigcProviderCodeForBake/)
    assert.match(vite, /import\.meta\.env\.VITE_AIGC_PROVIDER_CODE/)
    assert.match(vite, /aigc-shipping-provider-code\.mjs/)
  })
})
