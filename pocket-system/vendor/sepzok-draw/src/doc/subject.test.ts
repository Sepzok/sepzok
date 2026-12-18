import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { executeOp } from '../agent/tools.ts'
import { requireSubjectSession, setSubjectSession } from './critique.ts'
import { formRecipe, massesOverlap } from './forms.ts'
import { emptyDoc, snapshotForAgent } from './ops.ts'
import { PART_BODY, PART_STEM, rasterizePartMap } from './partMap.ts'
import { rasterizeLayer, rasterizeRgba } from './raster.ts'
import { paintSubjectOnDoc } from './subject.ts'

const BOX = {
  x: 10,
  y: 8,
  w: 44,
  h: 48,
  local: '#c23a2b',
  shadow: '#7a1f18',
  light: '#e86a4a',
  accent: '#3d6b2a',
  ground: '#d4c4a8',
  lightAngle: 225,
  form: 'apple' as const,
}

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
      if (a <= 20) continue
      sum += lumaAt(buf, w, x, y)
      n += 1
    }
  }
  return n ? sum / n : 0
}

function formRgba(form: 'apple' | 'pear' | 'bottle' | 'blob') {
  const doc = paintSubjectOnDoc(emptyDoc({ width: 64, height: 64 }), { ...BOX, form }).doc
  const layer = doc.layers.find((l) => l.name === '形体')
  assert.ok(layer)
  return rasterizeLayer(doc, layer)
}

function spanAt(buf: Uint8ClampedArray, w: number, y: number): number {
  let min = w
  let max = 0
  let n = 0
  for (let x = 0; x < w; x += 1) {
    if (buf[(y * w + x) * 4 + 3]! <= 20) continue
    min = Math.min(min, x)
    max = Math.max(max, x)
    n += 1
  }
  return n ? max - min + 1 : 0
}

describe('paintSubject', () => {
  it('repeats the same subject bytes', () => {
    const start = emptyDoc({ width: 64, height: 64 })
    const a = paintSubjectOnDoc(start, BOX).doc
    const b = paintSubjectOnDoc(start, BOX).doc
    assert.deepEqual(Uint8Array.from(rasterizeRgba(a)), Uint8Array.from(rasterizeRgba(b)))
  })

  it('keeps the shadow side darker than the light side', () => {
    const rgba = formRgba('apple')
    const dark = meanLuma(rgba, 64, 34, 34, 48, 50)
    const lit = meanLuma(rgba, 64, 14, 16, 28, 26)
    assert.ok(dark > 0)
    assert.ok(lit > 0)
    assert.ok(dark < lit)
  })

  it('keeps the apple solid where two lobes overlap', () => {
    const rgba = formRgba('apple')
    const a = rgba[(32 * 64 + 46) * 4 + 3]!
    assert.ok(a >= 240)
  })

  it('softens the apple silhouette instead of a hard cut', () => {
    const doc = paintSubjectOnDoc(emptyDoc({ width: 128, height: 128 }), {
      ...BOX,
      x: 20,
      y: 16,
      w: 88,
      h: 96,
    }).doc
    const layer = doc.layers.find((l) => l.name === '形体')
    assert.ok(layer)
    const rgba = rasterizeLayer(doc, layer)
    let mid = 0
    for (let y = 20; y <= 108; y += 1) {
      for (let x = 16; x <= 112; x += 1) {
        const a = rgba[(y * 128 + x) * 4 + 3]!
        if (a > 24 && a < 220) mid += 1
      }
    }
    assert.ok(mid >= 80)
  })

  it('keeps the apple outline from lining up on a vertical cut', () => {
    const rgba = formRgba('apple')
    const xs = new Set<number>()
    for (let y = 18; y <= 46; y += 1) {
      let right = -1
      for (let x = 63; x >= 0; x -= 1) {
        if (rgba[(y * 64 + x) * 4 + 3]! > 80) {
          right = x
          break
        }
      }
      if (right >= 0) xs.add(right)
    }
    assert.ok(xs.size >= 4)
  })

  it('fills the apple core opaquely', () => {
    const rgba = formRgba('apple')
    let inside = 0
    let solid = 0
    for (let y = 22; y <= 40; y += 1) {
      for (let x = 20; x <= 40; x += 1) {
        inside += 1
        if (rgba[(y * 64 + x) * 4 + 3]! >= 240) solid += 1
      }
    }
    assert.ok(solid / inside >= 0.95)
  })

  it('leaves a brighter highlight patch', () => {
    const rgba = formRgba('apple')
    const body = meanLuma(rgba, 64, 18, 20, 44, 44)
    let hi = 0
    for (let y = 16; y <= 36; y += 1) {
      for (let x = 16; x <= 36; x += 1) {
        if (rgba[(y * 64 + x) * 4 + 3]! <= 20) continue
        hi = Math.max(hi, lumaAt(rgba, 64, x, y))
      }
    }
    assert.ok(body > 0)
    assert.ok(hi > body)
  })

  it('keeps stem and leaf attached after recipe rebuild', () => {
    const start = paintSubjectOnDoc(emptyDoc({ width: 128, height: 128 }), {
      ...BOX,
      x: 20,
      y: 16,
      w: 88,
      h: 96,
    }).doc
    const nudged = executeOp(start, 'adjust_subject', { part: 'stem', op: 'nudge', dx: 12, dy: -16 })
    const back = executeOp(nudged.doc, 'adjust_subject', { part: 'stem', op: 'attach' })
    const layer = back.doc.layers.find((l) => l.name === '形体')
    assert.ok(layer)
    const rgba = rasterizeLayer(back.doc, layer)
    const seen = new Uint8Array(128 * 128)
    const stack = [64 + 72 * 128]
    seen[64 + 72 * 128] = 1
    let stem = 0
    let leaf = 0
    while (stack.length) {
      const p = stack.pop()!
      const x = p % 128
      const y = (p - x) / 128
      if (rgba[(y * 128 + x) * 4 + 3]! <= 40) continue
      if (y <= 28 && x >= 52 && x <= 78) stem += 1
      if (y <= 30 && x >= 64 && x <= 100) leaf += 1
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= 128 || ny >= 128) continue
        const n = ny * 128 + nx
        if (seen[n]) continue
        if (rgba[n * 4 + 3]! <= 40) continue
        seen[n] = 1
        stack.push(n)
      }
    }
    assert.ok(stem > 8)
    assert.ok(leaf > 8)
  })

  it('keeps stem and leaf attached to the apple', () => {
    const doc = paintSubjectOnDoc(emptyDoc({ width: 128, height: 128 }), {
      ...BOX,
      x: 20,
      y: 16,
      w: 88,
      h: 96,
    }).doc
    const layer = doc.layers.find((l) => l.name === '形体')
    assert.ok(layer)
    const rgba = rasterizeLayer(doc, layer)
    const seen = new Uint8Array(128 * 128)
    const stack = [64 + 72 * 128]
    seen[64 + 72 * 128] = 1
    let stem = 0
    let leaf = 0
    while (stack.length) {
      const p = stack.pop()!
      const x = p % 128
      const y = (p - x) / 128
      if (rgba[(y * 128 + x) * 4 + 3]! <= 40) continue
      if (y <= 28 && x >= 52 && x <= 78) stem += 1
      if (y <= 30 && x >= 64 && x <= 100) leaf += 1
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= 128 || ny >= 128) continue
        const n = ny * 128 + nx
        if (seen[n]) continue
        if (rgba[n * 4 + 3]! <= 40) continue
        seen[n] = 1
        stack.push(n)
      }
    }
    assert.ok(stem > 8)
    assert.ok(leaf > 8)
  })

  it('keeps the stem join from falling to a dark seam', () => {
    const input = { ...BOX, x: 20, y: 16, w: 88, h: 96 }
    const doc = paintSubjectOnDoc(emptyDoc({ width: 128, height: 128 }), input).doc
    const layer = doc.layers.find((l) => l.name === '形体')
    assert.ok(layer)
    const rgba = rasterizeLayer(doc, layer)
    const map = rasterizePartMap(128, 128, formRecipe('apple', input, 225), 225)
    let sum = 0
    let n = 0
    let min = 255
    for (let y = 16; y <= 48; y += 1) {
      for (let x = 48; x <= 80; x += 1) {
        const i = y * 128 + x
        if (map.ids[i] !== PART_STEM || map.cover[i]! <= 40) continue
        let nextToBody = false
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nidx = (y + dy) * 128 + (x + dx)
          if (nidx < 0 || nidx >= map.ids.length) continue
          if (map.ids[nidx] === PART_BODY) nextToBody = true
        }
        if (!nextToBody) continue
        const l = lumaAt(rgba, 128, x, y)
        sum += l
        min = Math.min(min, l)
        n += 1
      }
    }
    assert.ok(n > 0)
    assert.ok(sum / n > 70)
    assert.ok(min > 55)
  })

  it('keeps default apple stem and leaf coverage overlapping the fruit', () => {
    for (const box of [BOX, { ...BOX, x: 20, y: 16, w: 88, h: 96 }]) {
      const recipe = formRecipe('apple', box, 225)
      const stem = recipe.extras.find((p) => p.kind === 'stem')
      const leaf = recipe.extras.find((p) => p.kind === 'leaf')
      assert.ok(stem && leaf)
      assert.ok(massesOverlap(stem, recipe.bodies, 225))
      assert.ok(massesOverlap(leaf, [stem], 225))
    }
  })

  it('reattaches a nudged stem from the stored recipe', () => {
    const start = paintSubjectOnDoc(emptyDoc({ width: 64, height: 64 }), BOX).doc
    assert.ok(start.subject)
    const nudged = executeOp(start, 'adjust_subject', { part: 'stem', op: 'nudge', dx: 18, dy: -24 })
    assert.ok((nudged.doc.subject?.adjust.stemDy ?? 0) < 0)
    const back = executeOp(nudged.doc, 'adjust_subject', { part: 'stem', op: 'attach' })
    assert.equal(back.doc.subject?.adjust.stemDx, 0)
    assert.equal(back.doc.subject?.adjust.stemDy, 0)
    const recipe = formRecipe('apple', BOX, 225, back.doc.subject?.adjust)
    const stem = recipe.extras.find((p) => p.kind === 'stem')
    assert.ok(stem)
    assert.ok(massesOverlap(stem, recipe.bodies, 225))
  })

  it('calms the apple body organic', () => {
    const start = paintSubjectOnDoc(emptyDoc({ width: 64, height: 64 }), BOX).doc
    const before = rasterizeLayer(start, start.layers.find((l) => l.name === '形体')!)
    const { doc } = executeOp(start, 'adjust_subject', { part: 'body', op: 'calm' })
    assert.ok((doc.subject?.adjust.organic ?? 1) < (start.subject?.adjust.organic ?? 0))
    const after = rasterizeLayer(doc, doc.layers.find((l) => l.name === '形体')!)
    const spread = (buf: Uint8ClampedArray) => {
      const xs: number[] = []
      for (let y = 18; y <= 46; y += 1) {
        for (let x = 63; x >= 0; x -= 1) {
          if (buf[(y * 64 + x) * 4 + 3]! > 80) {
            xs.push(x)
            break
          }
        }
      }
      return xs.length ? Math.max(...xs) - Math.min(...xs) : 0
    }
    assert.ok(spread(after) > 1)
    assert.ok(spread(after) <= spread(before))
  })

  it('stores named parts on the document snapshot', () => {
    const { doc } = paintSubjectOnDoc(emptyDoc({ width: 64, height: 64 }), BOX)
    const snap = snapshotForAgent(doc)
    assert.ok(snap.subject)
    assert.ok(snap.subject.parts.some((p) => p.id === 'stem'))
    assert.ok(snap.subject.parts.some((p) => p.id === 'leaf'))
    assert.ok(snap.subject.parts.some((p) => p.id === 'body'))
  })

  it('rebuilds from the stored recipe after the session is cleared', () => {
    const start = paintSubjectOnDoc(emptyDoc({ width: 64, height: 64 }), BOX).doc
    setSubjectSession(null)
    const { doc } = executeOp(start, 'adjust_subject', { part: 'stem', op: 'attach' })
    assert.equal(doc.subject?.adjust.stemDx, 0)
    assert.equal(doc.subject?.adjust.stemDy, 0)
  })

  it('prefers the document recipe over a stale memory session', () => {
    const start = paintSubjectOnDoc(emptyDoc({ width: 64, height: 64 }), BOX).doc
    assert.ok(start.subject)
    const stale = requireSubjectSession()
    const loaded = {
      ...start,
      subject: {
        ...start.subject,
        adjust: { ...start.subject.adjust, stemDy: -40 },
      },
    }
    const session = requireSubjectSession(loaded)
    const stem = session.silhouette.find((part) => part.kind === 'stem')
    const staleStem = stale.silhouette.find((part) => part.kind === 'stem')
    assert.ok(stem && staleStem)
    assert.ok(stem.y !== staleStem.y)
  })

  it('throws when there is no painted subject', () => {
    assert.throws(
      () => executeOp(emptyDoc({ width: 64, height: 64 }), 'adjust_subject', { part: 'stem', op: 'attach' }),
      /还没有铺过物体/,
    )
  })

  it('keeps apple stem pixels above the fruit', () => {
    const rgba = formRgba('apple')
    let stem = 0
    for (let y = 8; y <= 16; y += 1) {
      for (let x = 28; x <= 36; x += 1) {
        if (rgba[(y * 64 + x) * 4 + 3]! > 20) stem += 1
      }
    }
    assert.ok(stem > 0)
  })

  it('makes a pear wider at the bottom', () => {
    const rgba = formRgba('pear')
    const top = spanAt(rgba, 64, 16)
    const bottom = spanAt(rgba, 64, 44)
    assert.ok(top > 0)
    assert.ok(bottom > top)
  })

  it('makes a bottle neck narrower than the body', () => {
    const rgba = formRgba('bottle')
    const neck = spanAt(rgba, 64, 16)
    const body = spanAt(rgba, 64, 46)
    assert.ok(neck > 0)
    assert.ok(body > neck)
  })

  it('accepts paint_subject and writes a form layer', () => {
    const { doc, result } = executeOp(emptyDoc({ width: 64, height: 64 }), 'paint_subject', { ...BOX })
    assert.ok(doc.layers.some((l) => l.name === '形体' && l.kind === 'raster'))
    assert.ok(rasterizeRgba(doc).some((n, i) => i % 4 === 3 && n > 0))
    assert.ok(result && typeof result === 'object')
  })

  it('throws when the range is too small', () => {
    assert.throws(
      () =>
        paintSubjectOnDoc(emptyDoc({ width: 32, height: 32 }), {
          x: 2,
          y: 2,
          w: 4,
          h: 4,
          local: '#c23a2b',
          form: 'blob',
        }),
      /铺色范围太小/,
    )
  })

  it('throws when form is missing', () => {
    assert.throws(
      () => executeOp(emptyDoc({ width: 64, height: 64 }), 'paint_subject', { x: 8, y: 8, w: 24, h: 24, local: '#c23a2b' }),
      /要写 form/,
    )
  })

  it('throws when local is missing', () => {
    assert.throws(
      () => executeOp(emptyDoc({ width: 64, height: 64 }), 'paint_subject', { x: 8, y: 8, w: 24, h: 24, form: 'blob' }),
      /local 必填/,
    )
  })
})
