import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { executeOp } from '../agent/tools.ts'
import { emptyDoc, fillRegion } from './ops.ts'
import { paintMassCoverage, paintMassOnLayer } from './mass.ts'
import { rasterizeLayer } from './raster.ts'

function lumaAt(buf: Uint8ClampedArray, w: number, x: number, y: number): number {
  const i = (y * w + x) * 4
  return (buf[i]! * 3 + buf[i + 1]! * 6 + buf[i + 2]!) / 10
}

function meanLuma(
  buf: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  let sum = 0
  let n = 0
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const a = buf[(y * w + x) * 4 + 3]!
      if (a <= 0) continue
      sum += lumaAt(buf, w, x, y)
      n += 1
    }
  }
  return n ? sum / n : 0
}

describe('paintMass', () => {
  it('repeats the same mass bytes', () => {
    const w = 48
    const h = 48
    const a = new Uint8ClampedArray(w * h * 4)
    const b = new Uint8ClampedArray(w * h * 4)
    const mass = { x: 6, y: 8, w: 32, h: 28, color: '#c45c26', role: 'local' as const }
    paintMassCoverage(a, w, h, mass)
    paintMassCoverage(b, w, h, mass)
    assert.deepEqual(Uint8Array.from(a), Uint8Array.from(b))
  })

  it('stays inside the ellipse after clip', () => {
    const w = 48
    const h = 48
    const buf = new Uint8ClampedArray(w * h * 4)
    paintMassCoverage(buf, w, h, { x: 8, y: 8, w: 24, h: 24, color: '#3b6ea5' })
    assert.equal(buf[(24 * w + 40) * 4 + 3], 0)
    assert.ok(buf[(20 * w + 20) * 4 + 3]! > 0)
  })

  it('leaves broken color inside the mass', () => {
    const w = 48
    const h = 48
    const buf = new Uint8ClampedArray(w * h * 4)
    paintMassCoverage(buf, w, h, { x: 4, y: 4, w: 40, h: 40, color: '#c45c26', role: 'local' })
    const seen = new Set<number>()
    for (let y = 12; y <= 36; y += 1) {
      for (let x = 12; x <= 36; x += 1) {
        const a = buf[(y * w + x) * 4 + 3]!
        if (a > 0) seen.add(lumaAt(buf, w, x, y))
      }
    }
    assert.ok(seen.size > 1)
  })

  it('paints shadow darker than local on the same geometry', () => {
    const w = 48
    const h = 48
    const local = new Uint8ClampedArray(w * h * 4)
    const shadow = new Uint8ClampedArray(w * h * 4)
    const box = { x: 6, y: 6, w: 36, h: 36, color: '#c45c26' }
    paintMassCoverage(local, w, h, { ...box, role: 'local' })
    paintMassCoverage(shadow, w, h, { ...box, role: 'shadow' })
    const a = meanLuma(local, w, 16, 16, 32, 32)
    const b = meanLuma(shadow, w, 16, 16, 32, 32)
    assert.ok(a > 0)
    assert.ok(b > 0)
    assert.ok(b < a)
  })

  it('throws when no layer is selected', () => {
    const doc = { ...emptyDoc({ width: 32, height: 32 }), selectedLayerId: null }
    assert.throws(
      () => paintMassOnLayer(doc, { x: 4, y: 4, w: 16, h: 16, color: '#1a1a1a' }),
      /没有选中的图层/,
    )
  })

  it('fills most of a local ellipse', () => {
    const w = 48
    const h = 48
    const buf = new Uint8ClampedArray(w * h * 4)
    paintMassCoverage(buf, w, h, { x: 4, y: 4, w: 40, h: 40, color: '#c45c26', role: 'local' })
    let inside = 0
    let painted = 0
    for (let y = 6; y <= 42; y += 1) {
      for (let x = 6; x <= 42; x += 1) {
        const nx = (x + 0.5 - 24) / 20
        const ny = (y + 0.5 - 24) / 20
        if (nx * nx + ny * ny >= 0.85) continue
        inside += 1
        if (buf[(y * w + x) * 4 + 3]! > 20) painted += 1
      }
    }
    assert.ok(inside > 0)
    assert.ok(painted / inside > 0.85)
  })

  it('does not wipe pixels outside the new mass', () => {
    let doc = fillRegion(emptyDoc({ width: 32, height: 32 }), '#2f6f4e')
    doc = paintMassOnLayer(doc, { x: 8, y: 8, w: 14, h: 14, color: '#c45c26', role: 'local' })
    const rgba = rasterizeLayer(doc, doc.layers[0]!)
    assert.equal(rgba[0], 47)
    assert.equal(rgba[1], 111)
    assert.equal(rgba[2], 78)
    assert.ok(rgba[3]! > 0)
  })

  it('keeps plane coverage inside the rounded rectangle', () => {
    const w = 48
    const h = 48
    const buf = new Uint8ClampedArray(w * h * 4)
    paintMassCoverage(buf, w, h, {
      x: 14,
      y: 8,
      w: 12,
      h: 32,
      color: '#3b6ea5',
      role: 'local',
      shape: 'plane',
      direction: 90,
    })
    assert.ok(buf[(24 * w + 20) * 4 + 3]! > 0)
    assert.equal(buf[(24 * w + 40) * 4 + 3], 0)
  })

  it('accepts mass_paint and leaves a raster stroke', () => {
    const start = emptyDoc({ width: 32, height: 32 })
    const { doc } = executeOp(start, 'mass_paint', {
      x: 4,
      y: 4,
      w: 22,
      h: 20,
      color: '#2f6f4e',
      role: 'local',
    })
    const layer = doc.layers[0]!
    assert.equal(layer.kind, 'raster')
    const rgba = rasterizeLayer(doc, layer)
    assert.ok(rgba.some((n, i) => i % 4 === 3 && n > 0))
  })
})
