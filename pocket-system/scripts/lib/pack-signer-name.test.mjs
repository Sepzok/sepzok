import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { claimsPublisher, packSignerCommonName } from './pack-signer-name.mjs'

describe('pack signer name', () => {
  it('uses the light app name', () => {
    assert.equal(packSignerCommonName('记账'), '记账')
  })

  it('drops a publisher brand so the cert is not the company', () => {
    assert.equal(packSignerCommonName('随造'), '应用')
    assert.equal(packSignerCommonName('随造记账'), '记账')
    assert.equal(packSignerCommonName('Sepzok Player'), 'Player')
    assert.equal(packSignerCommonName('SEPZOK Notes'), 'Notes')
    assert.equal(claimsPublisher('CN=Sepzok Player'), true)
    assert.equal(claimsPublisher('CN=记账'), false)
    assert.equal(claimsPublisher('CN=应用'), false)
  })

  it('caps the common name at 64 UTF-8 bytes', () => {
    const name = packSignerCommonName('记'.repeat(40))
    assert.equal(Buffer.byteLength(name, 'utf8') <= 64, true)
    assert.equal(name.length, 21)
  })
})
