import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  classifyDisplayScanPayload,
  displayQrPayload,
  normalizeDisplayCode,
} from '../web/displayCast/codes.ts'

describe('display cast codes', () => {
  it('accepts eight-char codes and D: payloads', () => {
    assert.equal(normalizeDisplayCode('AbCd1234'), 'abcd1234')
    assert.equal(normalizeDisplayCode('D:efgh5678'), 'efgh5678')
    assert.equal(normalizeDisplayCode('d:ABCDEF12'), 'abcdef12')
  })

  it('reads claim and room URLs plus ?display=', () => {
    assert.equal(
      normalizeDisplayCode('https://example.test/v1/display/claim/abcd1234'),
      'abcd1234',
    )
    assert.equal(
      normalizeDisplayCode('https://example.test/v1/display/r/efgh5678'),
      'efgh5678',
    )
    assert.equal(
      normalizeDisplayCode('https://pocket.test/?display=D:abcd1234'),
      'abcd1234',
    )
  })

  it('rejects short or two-digit match codes', () => {
    assert.equal(normalizeDisplayCode('12'), null)
    assert.equal(normalizeDisplayCode('0471'), null)
    assert.equal(normalizeDisplayCode(''), null)
  })

  it('builds the room QR payload', () => {
    assert.equal(displayQrPayload('AbCd1234'), 'D:abcd1234')
  })

  it('classifies host-scan payloads without guessing other flows', () => {
    assert.deepEqual(classifyDisplayScanPayload('D:abcd1234'), {
      kind: 'display',
      code: 'abcd1234',
    })
    assert.deepEqual(
      classifyDisplayScanPayload('https://pocket.test/v1/display/claim/efgh5678'),
      { kind: 'display', code: 'efgh5678' },
    )
    assert.deepEqual(classifyDisplayScanPayload('https://example.test/login'), {
      kind: 'unknown',
    })
  })
})
