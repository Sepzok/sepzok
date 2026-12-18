import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { executeOp } from '../agent/tools.ts'
import {
  compositeStroke,
  createStrokePaintState,
  paintStroke,
  type BrushSettings,
} from './brush.ts'
import { addLayer, addShape, emptyDoc, fillRegion, paintStrokeOnLayer } from './ops.ts'
import { BRUSH_PRESETS, brushFromPreset } from './presets.ts'
import { rasterizeLayer, rasterizeRgbaWithLayer } from './raster.ts'

const hard: BrushSettings = { size: 6, hardness: 1, opacity: 1, flow: 0.45, color: '#1a1a1a' }

function alphaAt(buf: Uint8ClampedArray, w: number, x: number, y: number): number {
  return buf[(y * w + x) * 4 + 3]!
}

function paintedBox(buf: Uint8ClampedArray, w: number, h: number) {
  let x0 = w
  let y0 = h
  let x1 = 0
  let y1 = 0
  let count = 0
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (alphaAt(buf, w, x, y) <= 0) continue
      count += 1
      if (x < x0) x0 = x
      if (y < y0) y0 = y
      if (x > x1) x1 = x
      if (y > y1) y1 = y
    }
  }
  return { count, x0, y0, x1, y1 }
}

describe('brush stamps', () => {
  it('leaves a soft fringe when hardness is low', () => {
    const w = 32
    const h = 32
    const buf = new Uint8ClampedArray(w * h * 4)
    paintStroke(buf, w, h, [{ x: 16, y: 16, pressure: 1 }], {
      size: 16,
      hardness: 0,
      opacity: 1,
      color: '#c45c26',
    })
    const center = ((16 * w + 16) * 4) + 3
    const edge = ((16 * w + 23) * 4) + 3
    assert.ok(buf[center]! > 200)
    assert.ok(buf[edge]! > 0)
    assert.ok(buf[edge]! < buf[center]!)
  })

  it('does not restamp the previous dab when leftover state continues', () => {
    const w = 16
    const h = 16
    const once = new Uint8ClampedArray(w * h * 4)
    const live = new Uint8ClampedArray(w * h * 4)
    const points = [
      { x: 4, y: 4, pressure: 1 },
      { x: 10, y: 4, pressure: 1 },
    ]
    paintStroke(once, w, h, points, hard)
    const state = createStrokePaintState(points[0])
    paintStroke(live, w, h, [points[0]!], hard, { state })
    paintStroke(live, w, h, points, hard, { state })
    assert.deepEqual(Uint8Array.from(live), Uint8Array.from(once))
  })

  it('erases through coverage composite instead of emptying an erase buffer', () => {
    const start = emptyDoc({ width: 24, height: 24 })
    const filled = paintStrokeOnLayer(start, [{ x: 12, y: 12, pressure: 1 }], {
      size: 20,
      hardness: 1,
      opacity: 1,
      flow: 1,
      color: '#1a1a1a',
    })
    const painted = rasterizeLayer(filled, filled.layers[0]!)
    assert.ok(painted[(12 * 24 + 12) * 4 + 3]! > 200)
    const erased = paintStrokeOnLayer(filled, [{ x: 12, y: 12, pressure: 1 }], {
      size: 20,
      hardness: 1,
      opacity: 1,
      flow: 1,
      erase: true,
    })
    const after = rasterizeLayer(erased, erased.layers[0]!)
    assert.equal(after[(12 * 24 + 12) * 4 + 3], 0)
  })
})

describe('brush engine', () => {
  it('leaves gaps when spacing is wide', () => {
    const w = 48
    const h = 32
    const buf = new Uint8ClampedArray(w * h * 4)
    paintStroke(
      buf,
      w,
      h,
      [
        { x: 8, y: 16, pressure: 1 },
        { x: 40, y: 16, pressure: 1 },
      ],
      { size: 4, hardness: 1, opacity: 1, flow: 1, spacing: 4, color: '#1a1a1a' },
    )
    assert.equal(alphaAt(buf, w, 12, 16), 0)
    assert.ok(alphaAt(buf, w, 8, 16) > 200)
  })

  it('paints a wide ellipse farther on the long axis', () => {
    const w = 32
    const h = 32
    const buf = new Uint8ClampedArray(w * h * 4)
    paintStroke(buf, w, h, [{ x: 16, y: 16, pressure: 1 }], {
      size: 20,
      hardness: 1,
      opacity: 1,
      flow: 1,
      spacing: 1,
      roundness: 0.35,
      angle: 0,
      color: '#1a1a1a',
    })
    assert.ok(alphaAt(buf, w, 22, 16) > 200)
    assert.equal(alphaAt(buf, w, 16, 22), 0)
  })

  it('scatters dabs off the path relative to scatter 0', () => {
    const w = 48
    const h = 48
    const line = [
      { x: 8, y: 24, pressure: 1 },
      { x: 40, y: 24, pressure: 1 },
    ]
    const tight = new Uint8ClampedArray(w * h * 4)
    const loose = new Uint8ClampedArray(w * h * 4)
    const base = { size: 6, hardness: 1, opacity: 1, flow: 1, spacing: 0.4, color: '#1a1a1a' }
    paintStroke(tight, w, h, line, { ...base, scatter: 0 })
    paintStroke(loose, w, h, line, { ...base, scatter: 1 })
    const a = paintedBox(tight, w, h)
    const b = paintedBox(loose, w, h)
    assert.ok(b.y1 - b.y0 > a.y1 - a.y0)
  })

  it('varies interior alpha when texture is on', () => {
    const w = 24
    const h = 24
    const buf = new Uint8ClampedArray(w * h * 4)
    paintStroke(buf, w, h, [{ x: 12, y: 12, pressure: 1 }], {
      size: 18,
      hardness: 1,
      opacity: 1,
      flow: 1,
      texture: 1,
      color: '#1a1a1a',
    })
    const seen = new Set<number>()
    for (let y = 8; y <= 16; y += 1) {
      for (let x = 8; x <= 16; x += 1) {
        const a = alphaAt(buf, w, x, y)
        if (a > 0) seen.add(a)
      }
    }
    assert.ok(seen.size > 1)
  })

  it('repeats the same stroke bytes with a seeded scatter', () => {
    const w = 32
    const h = 32
    const a = new Uint8ClampedArray(w * h * 4)
    const b = new Uint8ClampedArray(w * h * 4)
    const brush = { size: 8, hardness: 1, opacity: 1, flow: 1, scatter: 0.8, color: '#3b6ea5' }
    const points = [
      { x: 6, y: 16, pressure: 1 },
      { x: 26, y: 16, pressure: 1 },
    ]
    paintStroke(a, w, h, points, brush)
    paintStroke(b, w, h, points, brush)
    assert.deepEqual(Uint8Array.from(a), Uint8Array.from(b))
  })

  it('caps a stroke by opacity and still builds with low flow', () => {
    const w = 16
    const h = 16
    const points = Array.from({ length: 8 }, () => ({ x: 8, y: 8, pressure: 1 }))
    const capped = new Uint8ClampedArray(w * h * 4)
    const coverage = new Uint8ClampedArray(w * h * 4)
    paintStroke(coverage, w, h, points, { size: 10, hardness: 1, opacity: 1, flow: 1, color: '#1a1a1a' })
    compositeStroke(capped, coverage, 0.3)
    assert.ok(alphaAt(capped, w, 8, 8) > 40)
    assert.ok(alphaAt(capped, w, 8, 8) <= 80)

    const thin = new Uint8ClampedArray(w * h * 4)
    const built = new Uint8ClampedArray(w * h * 4)
    const light = { size: 10, hardness: 1, opacity: 1, flow: 0.2, color: '#1a1a1a' }
    paintStroke(thin, w, h, [points[0]!], light)
    paintStroke(built, w, h, [points[0]!], light)
    paintStroke(built, w, h, [points[0]!], light)
    assert.ok(alphaAt(built, w, 8, 8) > alphaAt(thin, w, 8, 8))
  })

  it('snaps the dab center to a pixel', () => {
    const w = 20
    const h = 20
    const snapped = new Uint8ClampedArray(w * h * 4)
    const exact = new Uint8ClampedArray(w * h * 4)
    const brush = { size: 3, hardness: 1, opacity: 1, flow: 1, pixelSnap: true, color: '#1a1a1a' }
    paintStroke(snapped, w, h, [{ x: 10.4, y: 10.6, pressure: 1 }], brush)
    paintStroke(exact, w, h, [{ x: 10, y: 11, pressure: 1 }], brush)
    assert.deepEqual(Uint8Array.from(snapped), Uint8Array.from(exact))
  })

  it('smears neighbor color along the stroke when wet', () => {
    const w = 32
    const h = 24
    const buf = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4
        if (x < 14) {
          buf[i] = 220
          buf[i + 1] = 30
          buf[i + 2] = 30
        } else {
          buf[i] = 30
          buf[i + 1] = 40
          buf[i + 2] = 210
        }
        buf[i + 3] = 255
      }
    }
    paintStroke(
      buf,
      w,
      h,
      [
        { x: 10, y: 12, pressure: 1 },
        { x: 22, y: 12, pressure: 1 },
      ],
      {
        size: 10,
        hardness: 1,
        opacity: 1,
        flow: 0.85,
        wet: 0.9,
        pickup: 0,
        texture: 0,
        scatter: 0,
        color: '#2a4ad4',
      },
    )
    const i = (12 * w + 16) * 4
    assert.ok(buf[i]! > 60)
    assert.ok(buf[i + 2]! > 40)
  })

  it('mixes into existing pixels when wet', () => {
    const w = 24
    const h = 24
    const buf = new Uint8ClampedArray(w * h * 4)
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = 220
      buf[i + 1] = 40
      buf[i + 2] = 30
      buf[i + 3] = 255
    }
    paintStroke(buf, w, h, [{ x: 12, y: 12, pressure: 1 }], {
      size: 14,
      hardness: 1,
      opacity: 1,
      flow: 1,
      wet: 0.55,
      pickup: 0,
      color: '#2a4ad4',
    })
    const i = (12 * w + 12) * 4
    assert.ok(buf[i]! > 40)
    assert.ok(buf[i + 2]! > 40)
    assert.ok(buf[i]! < 220)
    assert.ok(buf[i + 2]! < 210)
  })

  it('lists nine presets and keeps hard-round spacing at 0.28', () => {
    assert.equal(BRUSH_PRESETS.length, 9)
    assert.deepEqual(
      BRUSH_PRESETS.map((row) => row.id),
      ['hard-round', 'soft-round', 'pencil', 'ink', 'marker', 'airbrush', 'charcoal', 'pixel', 'oil'],
    )
    assert.equal(brushFromPreset('硬圆').spacing, 0.28)
    assert.equal(brushFromPreset('hard-round').hardness, 0.72)
    assert.ok((brushFromPreset('油画').texture ?? 0) > 0.4)
    assert.equal(brushFromPreset('oil').spacing, 0.22)
    assert.ok((brushFromPreset('oil').wet ?? 0) > 0.4)
  })
})

describe('paintStrokeOnLayer', () => {
  it('commits one raster stroke instead of a pile of ellipses', () => {
    const start = emptyDoc({ width: 48, height: 48 })
    const next = paintStrokeOnLayer(
      start,
      [
        { x: 8, y: 8, pressure: 0.85 },
        { x: 28, y: 20, pressure: 0.85 },
      ],
      { size: 10, hardness: 0.7, opacity: 1, color: '#3b6ea5' },
    )
    const layer = next.layers[0]!
    assert.equal(layer.kind, 'raster')
    assert.equal(layer.shapes.length, 0)
    assert.ok(layer.rgbaB64)
    assert.equal(next.level, start.level)
    assert.equal(start.layers[0]!.shapes.length, 0)
  })

  it('paints only the selected layer when compositing preview', () => {
    let doc = fillRegion(emptyDoc({ width: 16, height: 16 }), '#2f6f4e')
    doc = addLayer(doc, '上')
    doc = addShape(doc, { kind: 'rect', x: 0, y: 0, w: 4, h: 4, fill: '#c45c26' })
    const bottom = doc.layers[0]!
    const painted = rasterizeLayer(doc, bottom)
    paintStroke(painted, 16, 16, [{ x: 12, y: 12, pressure: 1 }], {
      size: 8,
      hardness: 1,
      opacity: 1,
      color: '#3b6ea5',
    })
    const preview = rasterizeRgbaWithLayer(doc, { layerId: bottom.id, rgba: painted })
    const topCorner = (0 * 16 + 0) * 4
    assert.equal(preview[topCorner], 196)
    assert.equal(preview[topCorner + 1], 92)
  })

  it('applies opacity when painting wet in place', () => {
    const start = fillRegion(emptyDoc({ width: 24, height: 24 }), '#c23a2b')
    const full = paintStrokeOnLayer(start, [{ x: 12, y: 12, pressure: 1 }], {
      size: 16,
      hardness: 1,
      opacity: 1,
      flow: 1,
      wet: 0.4,
      pickup: 0,
      color: '#2a4ad4',
    })
    const thin = paintStrokeOnLayer(start, [{ x: 12, y: 12, pressure: 1 }], {
      size: 16,
      hardness: 1,
      opacity: 0.25,
      flow: 1,
      wet: 0.4,
      pickup: 0,
      color: '#2a4ad4',
    })
    const a = rasterizeLayer(full, full.layers[0]!)
    const b = rasterizeLayer(thin, thin.layers[0]!)
    const i = (12 * 24 + 12) * 4 + 2
    assert.ok(a[i]! > b[i]!)
  })

  it('accepts stroke_paint preset 铅笔', () => {
    const start = emptyDoc({ width: 32, height: 32 })
    const { doc } = executeOp(start, 'stroke_paint', {
      preset: '铅笔',
      points: [
        { x: 6, y: 8, pressure: 1 },
        { x: 22, y: 18, pressure: 0.7 },
      ],
      color: '#1a1a1a',
    })
    const layer = doc.layers[0]!
    assert.equal(layer.kind, 'raster')
    assert.ok(layer.rgbaB64)
    const rgba = rasterizeLayer(doc, layer)
    assert.ok(rgba.some((n, i) => i % 4 === 3 && n > 0))
  })
})
