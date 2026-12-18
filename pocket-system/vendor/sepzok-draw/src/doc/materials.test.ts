import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseColor } from './raster.ts'
import { parseForm, parseMaterial, resolveMaterialColors } from './materials.ts'

function luma(hex: string): number {
  const [r, g, b] = parseColor(hex)
  return (r * 3 + g * 6 + b) / 10
}

function hue(hex: string): number {
  const [r, g, b] = parseColor(hex)
  const rr = r / 255
  const gg = g / 255
  const bb = b / 255
  const max = Math.max(rr, gg, bb)
  const min = Math.min(rr, gg, bb)
  if (max === min) return 0
  const d = max - min
  let h = 0
  if (max === rr) h = (gg - bb) / d + (gg < bb ? 6 : 0)
  else if (max === gg) h = (bb - rr) / d + 2
  else h = (rr - gg) / d + 4
  return h * 60
}

describe('materials', () => {
  it('makes fruit shadow cooler than paint shadow', () => {
    const local = '#c23a2b'
    const fruit = resolveMaterialColors('fruit', local)
    const paint = resolveMaterialColors('paint', local)
    const fruitHue = hue(fruit.shadow)
    const paintHue = hue(paint.shadow)
    assert.ok(fruitHue > paintHue)
    assert.ok(luma(fruit.shadow) < luma(fruit.local))
  })

  it('makes metal highlight closer to white', () => {
    const local = '#6a4a3a'
    const metal = resolveMaterialColors('metal', local)
    const paint = resolveMaterialColors('paint', local)
    assert.ok(luma(metal.spec) > luma(paint.spec))
    assert.ok(luma(metal.spec) > 230)
  })

  it('throws on a bad form or material', () => {
    assert.throws(() => parseForm(undefined), /要写 form/)
    assert.throws(() => parseForm('cube'), /要写 form/)
    assert.throws(() => parseMaterial('wood'), /材质无效/)
    assert.equal(parseMaterial(undefined), undefined)
  })
})
