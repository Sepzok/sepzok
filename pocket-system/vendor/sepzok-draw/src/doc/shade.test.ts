import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formRecipe } from './forms.ts'
import { resolveMaterialColors } from './materials.ts'
import { PART_BODY, rasterizePartMap, underpaintPartMap } from './partMap.ts'
import { shadeMasses, shadePalette, shadePartMap } from './shade.ts'

function lumaAt(buf: Uint8ClampedArray, w: number, x: number, y: number): number {
  const i = (y * w + x) * 4
  return (buf[i]! * 3 + buf[i + 1]! * 6 + buf[i + 2]!) / 10
}

function meanLuma(buf: Uint8ClampedArray, w: number, x0: number, y0: number, x1: number, y1: number): number {
  let sum = 0
  let n = 0
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (buf[(y * w + x) * 4 + 3]! < 200) continue
      sum += lumaAt(buf, w, x, y)
      n += 1
    }
  }
  return n ? sum / n : 0
}

describe('shadeMasses', () => {
  it('fills an ellipse opaquely from lighting, not offset masses', () => {
    const w = 48
    const h = 48
    const buf = new Uint8ClampedArray(w * h * 4)
    const colors = resolveMaterialColors('fruit', '#c23a2b')
    shadeMasses(buf, w, h, [{ name: '体', x: 4, y: 4, w: 40, h: 40, shape: 'ellipse', kind: 'body' }], colors, {
      lightAngle: 225,
    })
    let inside = 0
    let solid = 0
    for (let y = 10; y <= 38; y += 1) {
      for (let x = 10; x <= 38; x += 1) {
        const nx = (x + 0.5 - 24) / 20
        const ny = (y + 0.5 - 24) / 20
        if (nx * nx + ny * ny >= 0.7) continue
        inside += 1
        if (buf[(y * w + x) * 4 + 3]! >= 240) solid += 1
      }
    }
    assert.ok(inside > 0)
    assert.ok(solid / inside >= 0.95)
  })

  it('keeps the shadow side darker and a small specular peak', () => {
    const w = 48
    const h = 48
    const buf = new Uint8ClampedArray(w * h * 4)
    const colors = resolveMaterialColors('fruit', '#c23a2b')
    shadeMasses(buf, w, h, [{ name: '体', x: 4, y: 4, w: 40, h: 40, shape: 'ellipse', kind: 'body' }], colors, {
      lightAngle: 225,
    })
    const dark = meanLuma(buf, w, 28, 28, 38, 38)
    const lit = meanLuma(buf, w, 10, 10, 20, 20)
    assert.ok(dark > 0 && lit > 0)
    assert.ok(dark < lit)
    let peak = 0
    let filled = 0
    const body = meanLuma(buf, w, 16, 16, 32, 32)
    for (let y = 6; y <= 42; y += 1) {
      for (let x = 6; x <= 42; x += 1) {
        if (buf[(y * w + x) * 4 + 3]! < 200) continue
        filled += 1
        peak = Math.max(peak, lumaAt(buf, w, x, y))
      }
    }
    let hi = 0
    for (let y = 6; y <= 42; y += 1) {
      for (let x = 6; x <= 42; x += 1) {
        if (buf[(y * w + x) * 4 + 3]! < 200) continue
        if (lumaAt(buf, w, x, y) > peak * 0.86) hi += 1
      }
    }
    assert.ok(peak > body)
    assert.ok(hi / filled < 0.08)
  })

  it('mixes ground bounce on the underside', () => {
    const w = 48
    const h = 48
    const withGround = new Uint8ClampedArray(w * h * 4)
    const noGround = new Uint8ClampedArray(w * h * 4)
    const base = resolveMaterialColors('fruit', '#c23a2b')
    const mass = { name: '体', x: 4, y: 4, w: 40, h: 40, shape: 'ellipse' as const, kind: 'body' as const }
    shadeMasses(withGround, w, h, [mass], { ...base, ground: '#d4c4a8' }, { lightAngle: 225 })
    shadeMasses(noGround, w, h, [mass], base, { lightAngle: 225 })
    const i = (34 * w + 24) * 4
    assert.ok(withGround[i + 3]! >= 200)
    assert.ok(withGround[i + 1]! !== noGround[i + 1]! || withGround[i]! !== noGround[i]!)
  })

  it('blends pear lobes without a hole at the waist', () => {
    const w = 48
    const h = 48
    const buf = new Uint8ClampedArray(w * h * 4)
    const colors = resolveMaterialColors('fruit', '#c45c26')
    const recipe = formRecipe('pear', { x: 4, y: 2, w: 40, h: 44 }, 225)
    shadeMasses(buf, w, h, recipe.bodies, colors, { lightAngle: 225 })
    let filled = 0
    for (let x = 16; x <= 32; x += 1) {
      if (buf[(22 * w + x) * 4 + 3]! >= 200) filled += 1
    }
    assert.ok(filled >= 8)
  })
})

describe('shadePartMap', () => {
  const BOX = { x: 20, y: 16, w: 88, h: 96 }

  function luma3(r: number, g: number, b: number) {
    return (r * 3 + g * 6 + b) / 10
  }

  function rgb3(c: number[]): [number, number, number] {
    return [c[0]!, c[1]!, c[2]!]
  }

  function paintApple() {
    const recipe = formRecipe('apple', BOX, 225)
    const map = rasterizePartMap(128, 128, recipe, 225)
    const buf = new Uint8ClampedArray(128 * 128 * 4)
    const colors = resolveMaterialColors('fruit', '#c23a2b')
    const pal = shadePalette(colors)
    const flats = {
      shadow: rgb3(pal.shadow),
      bounce: rgb3(pal.ground),
      local: rgb3(pal.local),
      light: rgb3(pal.light),
      highlight: rgb3(pal.spec),
    }
    underpaintPartMap(buf, map, { body: flats, stem: flats, leaf: flats })
    shadePartMap(buf, map, recipe.parts, { body: colors, stem: colors, leaf: colors }, { lightAngle: 225 })
    return { map, buf }
  }

  it('softens band seams on the shaded apple, not only the export map', () => {
    const { map, buf } = paintApple()
    const HARD: Record<number, number> = {
      1: luma3(122, 31, 24),
      2: luma3(106, 42, 24),
      3: luma3(194, 58, 43),
      4: luma3(232, 106, 74),
      5: luma3(244, 196, 176),
      6: luma3(90, 24, 16),
    }
    let softSum = 0
    let hardSum = 0
    let n = 0
    for (let i = 0; i < map.ids.length; i += 1) {
      if (map.ids[i] !== PART_BODY || map.cover[i]! <= 80) continue
      const x = i % map.width
      if (x + 1 >= map.width) continue
      const j = i + 1
      if (map.ids[j] !== PART_BODY || map.cover[j]! <= 80) continue
      if (map.bands[i] === map.bands[j]) continue
      if (buf[i * 4 + 3]! <= 20 || buf[j * 4 + 3]! <= 20) continue
      const ha = HARD[map.bands[i]!]
      const hb = HARD[map.bands[j]!]
      if (ha === undefined || hb === undefined) continue
      softSum += Math.abs(
        luma3(buf[i * 4]!, buf[i * 4 + 1]!, buf[i * 4 + 2]!) -
          luma3(buf[j * 4]!, buf[j * 4 + 1]!, buf[j * 4 + 2]!),
      )
      hardSum += Math.abs(ha - hb)
      n += 1
    }
    assert.ok(n > 12)
    assert.ok(softSum / n < (hardSum / n) * 0.82)
  })

  it('keeps the stem-side dent darker than nearby flesh after shading', () => {
    const { map, buf } = paintApple()
    let dentSum = 0
    let dentN = 0
    let sx = 0
    let sy = 0
    for (let i = 0; i < map.ids.length; i += 1) {
      if (map.ids[i] !== PART_BODY || map.cover[i]! <= 80 || map.dent[i]! <= 80) continue
      if (buf[i * 4 + 3]! <= 20) continue
      dentSum += luma3(buf[i * 4]!, buf[i * 4 + 1]!, buf[i * 4 + 2]!)
      sx += i % map.width
      sy += Math.floor(i / map.width)
      dentN += 1
    }
    const cx = dentN ? sx / dentN : 64
    const cy = dentN ? sy / dentN : 32
    let fleshSum = 0
    let fleshN = 0
    for (let i = 0; i < map.ids.length; i += 1) {
      if (map.ids[i] !== PART_BODY || map.cover[i]! <= 80 || map.dent[i]! > 8) continue
      const x = i % map.width
      const y = Math.floor(i / map.width)
      if (Math.hypot(x - cx, y - cy) > 28) continue
      if (buf[i * 4 + 3]! <= 20) continue
      fleshSum += luma3(buf[i * 4]!, buf[i * 4 + 1]!, buf[i * 4 + 2]!)
      fleshN += 1
    }
    assert.ok(dentN > 8 && fleshN > 8)
    assert.ok(
      dentSum / dentN + 12 < fleshSum / fleshN,
      `dent ${dentSum / dentN} flesh ${fleshSum / fleshN}`,
    )
  })
})
