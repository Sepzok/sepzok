import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertDialOrigin,
  buildConnectionCode,
} from '../lib/connectionCode.mjs'

describe('buildConnectionCode dial origin', () => {
  it('accepts hosted https', () => {
    const code = buildConnectionCode({
      httpsOrigin: 'https://alpha.example',
      anonymousId: 'anon_a',
      name: 'alpha',
    })
    assert.match(code, /^sepzok-device:v1:/)
    assert.ok(code.includes('"origin":"https://alpha.example"'))
    assert.ok(!code.includes('127.0.0.1'))
  })

  it('accepts LAN http for phone dial', () => {
    const code = buildConnectionCode({
      origin: 'http://192.168.1.20:49152',
      anonymousId: 'anon_b',
      name: 'local-node',
    })
    assert.ok(code.includes('"origin":"http://192.168.1.20:49152"'))
    assert.ok(!code.includes('local.sepzok.dev'))
  })

  it('rejects loopback http', () => {
    assert.throws(
      () =>
        buildConnectionCode({
          origin: 'http://127.0.0.1:9',
          anonymousId: 'anon_c',
        }),
      /回环|127\.0\.0\.1/,
    )
    assert.throws(() => assertDialOrigin('http://localhost:9'), /回环/)
  })
})
