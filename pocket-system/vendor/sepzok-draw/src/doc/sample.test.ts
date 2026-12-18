import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { executeOp } from '../agent/tools.ts'
import { emptyDoc, setRasterLayer } from './ops.ts'
import { rgbaToB64 } from './raster.ts'
import { sampleReference } from './sample.ts'

function gradient(w: number, h: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const t = x / (w - 1)
      const i = (y * w + x) * 4
      buf[i] = Math.round(20 + t * 200)
      buf[i + 1] = Math.round(20 + t * 200)
      buf[i + 2] = Math.round(20 + t * 200)
      buf[i + 3] = 255
    }
  }
  return buf
}

describe('sampleReference', () => {
  it('reads light from the right on a left-dark image', () => {
    const src = gradient(48, 32)
    const copy = new Uint8ClampedArray(src)
    const sampled = sampleReference(src, 48, 32)
    assert.deepEqual(Uint8Array.from(src), Uint8Array.from(copy))
    assert.ok(sampled.lightAngle > -40 && sampled.lightAngle < 40)
    const local = parseInt(sampled.local.slice(1, 3), 16)
    const shadow = parseInt(sampled.shadow.slice(1, 3), 16)
    const light = parseInt(sampled.light.slice(1, 3), 16)
    assert.ok(shadow < local)
    assert.ok(local < light)
  })

  it('throws when too few pixels are visible', () => {
    const buf = new Uint8ClampedArray(16 * 16 * 4)
    assert.throws(() => sampleReference(buf, 16, 16), /参考图太小/)
  })

  it('samples a raster layer without changing the doc', () => {
    const rgba = gradient(32, 24)
    const start = setRasterLayer(emptyDoc({ width: 32, height: 24 }), rgbaToB64(rgba), { name: '参考' })
    const { doc, result } = executeOp(start, 'sample_reference', {})
    assert.equal(doc, start)
    assert.ok(result && typeof result === 'object' && 'lightAngle' in result)
  })
})
