import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  formatPrePairLabel,
  isWireShortCode,
  legacyAnonymousIdFromOrigin,
  shortCodeFromAnonymousId,
} from '../web/anonymousLabel.ts'

describe('anonymousLabel', () => {
  it('golden short codes match Android / macOS', () => {
    assert.equal(shortCodeFromAnonymousId('anon_desk_1'), 'TFZ2')
    assert.equal(shortCodeFromAnonymousId('anon_living_room'), '7A2S')
    assert.equal(shortCodeFromAnonymousId('anon_abc'), '2ZFV')
  })

  it('same anonymous_id yields same short code on both sides', () => {
    const id = 'anon_abc123def456'
    assert.equal(shortCodeFromAnonymousId(id), shortCodeFromAnonymousId(id))
    assert.match(shortCodeFromAnonymousId(id), /^[23456789A-Z]{4}$/)
  })

  it('different ids usually differ', () => {
    assert.notEqual(
      shortCodeFromAnonymousId('anon_a'),
      shortCodeFromAnonymousId('anon_b'),
    )
  })

  it('legacy anonymous id is stable from origin (not platform hash)', () => {
    const a = legacyAnonymousIdFromOrigin('http://192.168.1.8:8791/')
    const b = legacyAnonymousIdFromOrigin('http://192.168.1.8:8791')
    assert.equal(a, b)
    assert.match(a, /^legacy_[0-9a-f]+$/)
    assert.notEqual(
      shortCodeFromAnonymousId(a),
      shortCodeFromAnonymousId(
        legacyAnonymousIdFromOrigin('http://192.168.1.9:8791'),
      ),
    )
  })

  it('formats pre-pair label without ordinals', () => {
    const zh = formatPrePairLabel('anon_x', 'zh-CN')
    const en = formatPrePairLabel('anon_x', 'en')
    assert.match(zh, /^附近 [23456789A-Z]{4}$/)
    assert.match(en, /^Nearby [23456789A-Z]{4}$/)
    assert.doesNotMatch(zh, /设备 \d/)
  })

  it('isWireShortCode accepts alphabet only', () => {
    assert.equal(isWireShortCode('TFZ2'), true)
    assert.equal(isWireShortCode('tfz2'), false)
    assert.equal(isWireShortCode('anon_desk_1'), false)
    assert.equal(isWireShortCode(''), false)
  })
})

