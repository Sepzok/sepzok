import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { clipLayerToSilhouette, formRecipe, sampleMass } from './forms.ts'
import { addLayer, emptyDoc, writeLayerRgba } from './ops.ts'
import {
  BAND_LIGHT,
  BAND_LOCAL,
  BAND_SHADOW,
  PART_BODY,
  PART_LEAF,
  PART_STEM,
  clipLayerToPartMap,
  partMapToRgba,
  partsTouch,
  rasterizePartMap,
  underpaintPartMap,
} from './partMap.ts'
import { rasterizeLayer } from './raster.ts'

const BOX = { x: 20, y: 16, w: 88, h: 96 }

function appleMap(size = 128, adjust?: { organic?: number; stemDx?: number; stemDy?: number }) {
  const recipe = formRecipe('apple', BOX, 225, adjust)
  return { recipe, map: rasterizePartMap(size, size, recipe, 225) }
}

function countId(map: ReturnType<typeof rasterizePartMap>, id: number) {
  let n = 0
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] === id && map.cover[i]! > 40) n += 1
  }
  return n
}

function countBands(map: ReturnType<typeof rasterizePartMap>, id: number) {
  const counts: Record<number, number> = {}
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== id || map.cover[i]! <= 40) continue
    const band = map.bands[i]!
    counts[band] = (counts[band] || 0) + 1
  }
  return counts
}

function meanLuma(
  rgba: Uint8ClampedArray,
  map: ReturnType<typeof rasterizePartMap>,
  id: number,
  band: number,
) {
  let sum = 0
  let n = 0
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== id || map.bands[i] !== band || map.cover[i]! <= 80) continue
    const o = i * 4
    if (rgba[o + 3]! <= 20) continue
    sum += (rgba[o]! * 3 + rgba[o + 1]! * 6 + rgba[o + 2]!) / 10
    n += 1
  }
  return n ? sum / n : 0
}

function centroidX(map: ReturnType<typeof rasterizePartMap>, id: number, band: number) {
  let sx = 0
  let n = 0
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== id || map.bands[i] !== band || map.cover[i]! <= 40) continue
    sx += i % map.width
    n += 1
  }
  return n ? sx / n : 0
}

function luma3(r: number, g: number, b: number) {
  return (r * 3 + g * 6 + b) / 10
}

const HARD_BODY_LUMA: Record<number, number> = {
  1: luma3(122, 31, 24),
  2: luma3(106, 42, 24),
  3: luma3(194, 58, 43),
  4: luma3(232, 106, 74),
  5: luma3(244, 196, 176),
  6: luma3(90, 24, 16),
}

function meanCrossBandJump(rgba: Uint8ClampedArray, map: ReturnType<typeof rasterizePartMap>, id: number) {
  let sum = 0
  let n = 0
  const w = map.width
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== id || map.cover[i]! <= 80) continue
    const x = i % w
    if (x + 1 >= w) continue
    const j = i + 1
    if (map.ids[j] !== id || map.cover[j]! <= 80) continue
    if (map.bands[i] === map.bands[j]) continue
    if (rgba[i * 4 + 3]! <= 20 || rgba[j * 4 + 3]! <= 20) continue
    sum += Math.abs(
      luma3(rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!) -
        luma3(rgba[j * 4]!, rgba[j * 4 + 1]!, rgba[j * 4 + 2]!),
    )
    n += 1
  }
  return { mean: n ? sum / n : 0, n }
}

function meanHardBandJump(map: ReturnType<typeof rasterizePartMap>, id: number) {
  let sum = 0
  let n = 0
  const w = map.width
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== id || map.cover[i]! <= 80) continue
    const x = i % w
    if (x + 1 >= w) continue
    const j = i + 1
    if (map.ids[j] !== id || map.cover[j]! <= 80) continue
    const a = map.bands[i]!
    const b = map.bands[j]!
    if (a === b) continue
    const ha = HARD_BODY_LUMA[a]
    const hb = HARD_BODY_LUMA[b]
    if (ha === undefined || hb === undefined) continue
    sum += Math.abs(ha - hb)
    n += 1
  }
  return { mean: n ? sum / n : 0, n }
}

function meanDentLuma(rgba: Uint8ClampedArray, map: ReturnType<typeof rasterizePartMap>) {
  let sum = 0
  let n = 0
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== PART_BODY || map.cover[i]! <= 80 || map.dent[i]! <= 40) continue
    const o = i * 4
    if (rgba[o + 3]! <= 20) continue
    sum += luma3(rgba[o]!, rgba[o + 1]!, rgba[o + 2]!)
    n += 1
  }
  return { mean: n ? sum / n : 0, n }
}

function meanFleshNearDent(rgba: Uint8ClampedArray, map: ReturnType<typeof rasterizePartMap>) {
  let sx = 0
  let sy = 0
  let dn = 0
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== PART_BODY || map.dent[i]! <= 40 || map.cover[i]! <= 80) continue
    sx += i % map.width
    sy += Math.floor(i / map.width)
    dn += 1
  }
  const cx = dn ? sx / dn : map.width / 2
  const cy = dn ? sy / dn : map.height / 4
  let sum = 0
  let n = 0
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== PART_BODY || map.cover[i]! <= 80 || map.dent[i]! > 8) continue
    const x = i % map.width
    const y = Math.floor(i / map.width)
    if (Math.hypot(x - cx, y - cy) > map.width * 0.22) continue
    const o = i * 4
    if (rgba[o + 3]! <= 20) continue
    sum += luma3(rgba[o]!, rgba[o + 1]!, rgba[o + 2]!)
    n += 1
  }
  return { mean: n ? sum / n : 0, n }
}

function meanRgb(rgba: Uint8ClampedArray, map: ReturnType<typeof rasterizePartMap>, id: number) {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i < map.ids.length; i += 1) {
    if (map.ids[i] !== id || map.cover[i]! <= 80) continue
    const o = i * 4
    r += rgba[o]!
    g += rgba[o + 1]!
    b += rgba[o + 2]!
    n += 1
  }
  return n ? { r: r / n, g: g / n, b: b / n, n } : { r: 0, g: 0, b: 0, n: 0 }
}

describe('partMap', () => {
  it('connects apple stem and leaf on the color-block map', () => {
    const { map } = appleMap()
    assert.ok(countId(map, PART_BODY) > 80)
    assert.ok(countId(map, PART_STEM) > 8)
    assert.ok(countId(map, PART_LEAF) > 8)
    assert.ok(partsTouch(map, PART_STEM, PART_BODY))
    assert.ok(partsTouch(map, PART_LEAF, PART_STEM))
  })

  it('keeps distinct flat hues for body, stem, and leaf', () => {
    const { map } = appleMap()
    const rgba = partMapToRgba(map)
    const body = meanRgb(rgba, map, PART_BODY)
    const stem = meanRgb(rgba, map, PART_STEM)
    const leaf = meanRgb(rgba, map, PART_LEAF)
    assert.ok(body.n > 0 && stem.n > 0 && leaf.n > 0)
    assert.ok(body.r > body.g + 20)
    assert.ok(stem.r > stem.b && stem.g > 30)
    assert.ok(leaf.g > leaf.r)
  })

  it('clips from the part map, not a second ellipse sample', () => {
    const { recipe, map } = appleMap(64)
    const x = 2
    const y = 2
    const stem = recipe.extras.find((p) => p.kind === 'stem')
    assert.ok(stem)
    assert.equal(sampleMass(x, y, stem, 225), null)
    const i = y * 64 + x
    map.ids[i] = PART_STEM
    map.cover[i] = 255
    const painted = new Uint8ClampedArray(64 * 64 * 4)
    painted[i * 4] = 180
    painted[i * 4 + 1] = 90
    painted[i * 4 + 2] = 40
    painted[i * 4 + 3] = 255
    let doc = addLayer(emptyDoc({ width: 64, height: 64 }), '形体')
    const layerId = doc.selectedLayerId!
    doc = writeLayerRgba(doc, painted, layerId)
    const fromMap = clipLayerToPartMap(doc, layerId, map)
    const fromEllipse = clipLayerToSilhouette(doc, layerId, recipe.parts, 225)
    const mapRgba = rasterizeLayer(fromMap, fromMap.layers.find((l) => l.id === layerId)!)
    const ellipseRgba = rasterizeLayer(fromEllipse, fromEllipse.layers.find((l) => l.id === layerId)!)
    assert.ok(mapRgba[i * 4 + 3]! > 200)
    assert.equal(ellipseRgba[i * 4 + 3]!, 0)
  })

  it('splits the apple body into light, local, and shadow blocks', () => {
    const { map } = appleMap()
    const counts = countBands(map, PART_BODY)
    assert.ok(counts[BAND_SHADOW]! > 20)
    assert.ok(counts[BAND_LOCAL]! > 20)
    assert.ok(counts[BAND_LIGHT]! > 20)
    const rgba = partMapToRgba(map)
    const shadow = meanLuma(rgba, map, PART_BODY, BAND_SHADOW)
    const local = meanLuma(rgba, map, PART_BODY, BAND_LOCAL)
    const light = meanLuma(rgba, map, PART_BODY, BAND_LIGHT)
    assert.ok(light > local)
    assert.ok(local > shadow)
  })

  it('paints underpaint from lighting bands, not one local flat', () => {
    const { map } = appleMap()
    const buf = new Uint8ClampedArray(128 * 128 * 4)
    underpaintPartMap(buf, map, {
      body: {
        shadow: [80, 20, 16],
        bounce: [90, 36, 20],
        local: [194, 58, 43],
        light: [232, 120, 80],
        highlight: [244, 200, 180],
      },
      stem: {
        shadow: [60, 40, 24],
        bounce: [70, 48, 28],
        local: [106, 70, 48],
        light: [140, 100, 64],
        highlight: [168, 128, 88],
      },
      leaf: {
        shadow: [32, 58, 22],
        bounce: [40, 68, 28],
        local: [61, 107, 42],
        light: [92, 148, 64],
        highlight: [140, 188, 110],
      },
    })
    const shadow = meanLuma(buf, map, PART_BODY, BAND_SHADOW)
    const local = meanLuma(buf, map, PART_BODY, BAND_LOCAL)
    const light = meanLuma(buf, map, PART_BODY, BAND_LIGHT)
    assert.ok(light > local)
    assert.ok(local > shadow)
  })

  it('moves the light block when the light angle flips', () => {
    const left = rasterizePartMap(128, 128, formRecipe('apple', BOX, 225), 225)
    const right = rasterizePartMap(128, 128, formRecipe('apple', BOX, 45), 45)
    const leftLit = centroidX(left, PART_BODY, BAND_LIGHT)
    const leftDark = centroidX(left, PART_BODY, BAND_SHADOW)
    const rightLit = centroidX(right, PART_BODY, BAND_LIGHT)
    const rightDark = centroidX(right, PART_BODY, BAND_SHADOW)
    assert.ok(leftLit < leftDark)
    assert.ok(rightLit > rightDark)
  })

  it('softens lighting-band seams instead of a hard cut', () => {
    const { map } = appleMap()
    const rgba = partMapToRgba(map)
    const soft = meanCrossBandJump(rgba, map, PART_BODY)
    const hard = meanHardBandJump(map, PART_BODY)
    assert.ok(soft.n > 12)
    assert.ok(hard.mean > 0)
    assert.ok(soft.mean < hard.mean * 0.82)
  })

  it('keeps the stem-side dent darker than nearby flesh', () => {
    const { map } = appleMap()
    const rgba = partMapToRgba(map)
    const dent = meanDentLuma(rgba, map)
    const flesh = meanFleshNearDent(rgba, map)
    assert.ok(dent.n > 8)
    assert.ok(flesh.n > 8)
    assert.ok(dent.mean + 12 < flesh.mean)
    let dentPx = 0
    for (let i = 0; i < map.ids.length; i += 1) {
      if (map.ids[i] === PART_BODY && map.cover[i]! > 80 && map.dent[i]! > 40) dentPx += 1
    }
    assert.ok(dentPx > 8)
  })

  it('rebuilds a connected map after the stem is attached', () => {
    const nudged = appleMap(128, { stemDx: 18, stemDy: -24 })
    const attached = appleMap(128, { stemDx: 0, stemDy: 0 })
    assert.ok(partsTouch(attached.map, PART_STEM, PART_BODY))
    assert.ok(partsTouch(attached.map, PART_LEAF, PART_STEM))
    assert.ok(countId(nudged.map, PART_STEM) > 0)
  })
})
