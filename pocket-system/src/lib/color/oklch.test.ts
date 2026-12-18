import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isLinearSrgbInGamut, oklchToHex, oklchToLinearSrgb } from './oklch.ts'

describe('oklchToHex', () => {
  it('maps the white and black points', () => {
    assert.equal(oklchToHex({ l: 1, c: 0, h: 0 }), '#ffffff')
    assert.equal(oklchToHex({ l: 0, c: 0, h: 0 }), '#000000')
  })

  it('keeps a moderate chroma inside sRGB and rejects a chroma past the cap', () => {
    const inside = oklchToLinearSrgb({ l: 0.6, c: 0.05, h: 30 })
    assert.equal(isLinearSrgbInGamut(inside), true)
    const outside = oklchToLinearSrgb({ l: 0.6, c: 0.4, h: 30 })
    assert.equal(isLinearSrgbInGamut(outside), false)
  })
})
