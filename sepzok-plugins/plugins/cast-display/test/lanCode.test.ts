import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DISPLAY_LAN_PORT,
  decodeDisplayLanCode,
  displayLanHref,
  encodeDisplayLanCode,
  encodeDisplayLanCodeFromUrl,
  expectedDisplayLanCodeLength,
  formatDisplayLanCode,
} from '../web/displayCast/lanCode.ts'

describe('display LAN digit codes', () => {
  it('uses 6 digits for 192.168 and common /16s', () => {
    assert.equal(encodeDisplayLanCode('192.168.1.8'), '000264')
    assert.equal(expectedDisplayLanCodeLength('000264'), 6)
    assert.deepEqual(decodeDisplayLanCode('000264'), {
      host: '192.168.1.8',
      port: DISPLAY_LAN_PORT,
    })
    assert.equal(encodeDisplayLanCode('10.0.1.8'), '100264')
    assert.equal(encodeDisplayLanCode('172.16.0.1'), '300001')
  })

  it('uses 8 digits starting with 8 or 9 for the rest of 10/8 and 172.16/12', () => {
    const ten2 = encodeDisplayLanCode('10.2.0.1')
    assert.equal(ten2?.[0], '8')
    assert.equal(ten2?.length, 8)
    assert.equal(expectedDisplayLanCodeLength(ten2 || ''), 8)
    assert.deepEqual(decodeDisplayLanCode(ten2 || ''), {
      host: '10.2.0.1',
      port: DISPLAY_LAN_PORT,
    })
    const far = encodeDisplayLanCode('10.200.1.2')
    assert.equal(far?.[0], '9')
    assert.deepEqual(decodeDisplayLanCode(far || ''), {
      host: '10.200.1.2',
      port: DISPLAY_LAN_PORT,
    })
    const c172 = encodeDisplayLanCode('172.31.3.4')
    assert.equal(c172?.[0], '9')
    assert.deepEqual(decodeDisplayLanCode(c172 || ''), {
      host: '172.31.3.4',
      port: DISPLAY_LAN_PORT,
    })
  })

  it('prefers 6 digits when the /16 is in the codebook', () => {
    const code = encodeDisplayLanCode('10.0.255.254')
    assert.equal(code?.length, 6)
    assert.equal(code?.[0], '1')
    assert.deepEqual(decodeDisplayLanCode(code || ''), {
      host: '10.0.255.254',
      port: DISPLAY_LAN_PORT,
    })
  })

  it('does not treat the first six digits of an 8-digit code as a 6-digit code', () => {
    const eight = encodeDisplayLanCode('10.2.0.1')
    assert.ok(eight && eight.length === 8)
    assert.equal(expectedDisplayLanCodeLength(eight.slice(0, 6)), 8)
    assert.equal(decodeDisplayLanCode(eight.slice(0, 6)), null)
    assert.ok(decodeDisplayLanCode(eight))
  })

  it('round-trips a spread of private addresses', () => {
    const samples = [
      '192.168.0.1',
      '192.168.31.88',
      '10.0.0.2',
      '10.1.2.3',
      '10.2.0.0',
      '10.152.150.127',
      '10.152.150.128',
      '10.255.255.255',
      '172.16.255.255',
      '172.31.255.255',
    ]
    for (const ip of samples) {
      const code = encodeDisplayLanCode(ip)
      assert.ok(code, ip)
      const out = decodeDisplayLanCode(code)
      assert.equal(out?.host, ip, `${ip} via ${code}`)
      assert.equal(out?.port, DISPLAY_LAN_PORT)
    }
  })

  it('rejects public and incomplete input', () => {
    assert.equal(encodeDisplayLanCode('8.8.8.8'), null)
    assert.equal(decodeDisplayLanCode('00026'), null)
    assert.equal(decodeDisplayLanCode('8123456'), null)
    assert.equal(decodeDisplayLanCode('199999'), null)
  })

  it('formats and builds the jump URL', () => {
    assert.equal(formatDisplayLanCode('000264'), '000 264')
    assert.equal(formatDisplayLanCode('81234567'), '8123 4567')
    assert.equal(
      displayLanHref('192.168.1.8'),
      `http://192.168.1.8:${DISPLAY_LAN_PORT}/display`,
    )
    assert.equal(
      encodeDisplayLanCodeFromUrl('http://192.168.1.8:8765/display'),
      '000264',
    )
  })
})
