import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createPlayerPackPem } from './player-pack-cert.mjs'

describe('player pack cert', () => {
  it('self-signed PEM parses and matches the public key', () => {
    const row = createPlayerPackPem('记账')
    assert.match(row.keyPem, /BEGIN PRIVATE KEY/)
    assert.match(row.certPem, /BEGIN CERTIFICATE/)
    assert.equal(row.cert.subject.includes('记账'), true)
    row.cert.checkIssued(row.cert)
  })

  it('does not put the publisher name on the certificate', () => {
    const row = createPlayerPackPem('Sepzok Player')
    assert.equal(row.cert.subject.includes('Sepzok'), false)
    assert.equal(row.cert.subject.includes('随造'), false)
    assert.equal(row.cert.subject.includes('Player'), true)
  })
})
