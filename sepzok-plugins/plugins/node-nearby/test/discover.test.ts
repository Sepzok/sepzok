import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  encodeBeacon,
  parseBeacon,
} from '../web/discover.ts'
import {
  legacyAnonymousIdFromOrigin,
  shortCodeFromAnonymousId,
} from '../web/anonymousLabel.ts'

describe('openApp discover beacon', () => {
  it('encode includes short_code matching anonymous_id', () => {
    const text = encodeBeacon('http://192.168.1.8:8791/', 'anon_desk_1')
    const o = JSON.parse(text) as Record<string, unknown>
    assert.equal(o.short_code, 'TFZ2')
    assert.equal(o.anonymous_id, 'anon_desk_1')
    assert.equal(o.display_name, undefined)
    const b = parseBeacon(text)
    assert.equal(b?.short_code, 'TFZ2')
  })

  it('prefers wire short_code over recomputed legacy', () => {
    const origin = 'http://192.168.1.8:9'
    const legacyCode = shortCodeFromAnonymousId(
      legacyAnonymousIdFromOrigin(origin),
    )
    assert.notEqual(legacyCode, 'TFZ2')
    const b = parseBeacon(
      JSON.stringify({
        protocol: 'open-app',
        version: 1,
        origin,
        short_code: 'TFZ2',
      }),
    )
    assert.equal(b?.short_code, 'TFZ2')
    assert.notEqual(b?.short_code, legacyCode)
  })
})
