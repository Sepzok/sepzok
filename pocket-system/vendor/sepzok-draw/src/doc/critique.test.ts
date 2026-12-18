import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { executeOp } from '../agent/tools.ts'
import { formRecipe } from './forms.ts'
import {
  measureLayer,
  measureSubject,
  refineSubjectOnDoc,
  requireSubjectSession,
  subjectHints,
} from './critique.ts'
import { paintMassOnLayer } from './mass.ts'
import { emptyDoc } from './ops.ts'
import { rasterizeLayer } from './raster.ts'
import { paintSubjectOnDoc } from './subject.ts'

describe('critique', () => {
  it('shrinks an oversized highlight', () => {
    const painted = paintSubjectOnDoc(emptyDoc({ width: 64, height: 64 }), {
      x: 8,
      y: 8,
      w: 48,
      h: 48,
      local: '#c23a2b',
      form: 'blob',
      lightAngle: 225,
    })
    const session = requireSubjectSession()
    let doc = paintMassOnLayer(painted.doc, {
      x: 12,
      y: 12,
      w: 40,
      h: 40,
      color: '#ffffff',
      role: 'light',
      layerId: session.layerId,
      wet: 0,
    })
    const before = measureLayer(doc, session)
    doc = refineSubjectOnDoc(doc, 'highlight_smaller', session)
    const after = measureLayer(doc, session)
    assert.ok(before.highlightShare > 0.08)
    assert.ok(after.highlightShare < before.highlightShare)
  })

  it('fills most of the silhouette after paint_subject', () => {
    const painted = paintSubjectOnDoc(emptyDoc({ width: 64, height: 64 }), {
      x: 8,
      y: 8,
      w: 48,
      h: 48,
      local: '#3b6ea5',
      form: 'blob',
    })
    const session = requireSubjectSession()
    const layer = painted.doc.layers.find((l) => l.id === session.layerId)!
    const rgba = rasterizeLayer(painted.doc, layer)
    const recipe = formRecipe('blob', { x: 8, y: 8, w: 48, h: 48 }, 225)
    const metrics = measureSubject(rgba, 64, 64, recipe.bodies, 225, { x: 8, y: 8, w: 48, h: 48 })
    assert.ok(metrics.fillRatio > 0.82)
  })

  it('accepts refine_subject after paint_subject', () => {
    const start = executeOp(emptyDoc({ width: 64, height: 64 }), 'paint_subject', {
      x: 8,
      y: 8,
      w: 48,
      h: 48,
      local: '#c23a2b',
      form: 'blob',
    })
    const { doc } = executeOp(start.doc, 'refine_subject', { action: 'tighten_edge' })
    assert.ok(doc.layers.some((l) => l.name === '形体'))
    assert.throws(() => executeOp(doc, 'refine_subject', { action: 'zoom' }), /动作无效/)
  })

  it('tells the model not to tighten a faded silhouette', () => {
    const hints = subjectHints({
      darkMean: 80,
      lightMean: 120,
      highlightPeak: 180,
      highlightShare: 0.06,
      fillRatio: 0.96,
      edgeContrast: 0,
    })
    assert.ok(hints.some((line) => line.includes('不要 tighten_edge')))
    assert.equal(hints.some((line) => line.includes('可用 tighten_edge')), false)
  })

  it('returns hints after paint_subject', () => {
    const { result } = executeOp(emptyDoc({ width: 64, height: 64 }), 'paint_subject', {
      x: 8,
      y: 8,
      w: 48,
      h: 48,
      local: '#c23a2b',
      form: 'apple',
      ground: '#c9b48a',
    })
    assert.ok(result && typeof result === 'object')
    const hints = (result as { hints?: string[] }).hints
    assert.ok(Array.isArray(hints) && hints.length > 0)
    assert.ok(hints.some((line) => line.includes('不要 mass_paint')))
    assert.equal(hints.some((line) => line.includes('蒂没接上')), false)
  })

  it('names attach when the stem no longer overlaps the fruit', () => {
    const start = executeOp(emptyDoc({ width: 64, height: 64 }), 'paint_subject', {
      x: 8,
      y: 8,
      w: 48,
      h: 48,
      local: '#c23a2b',
      form: 'apple',
    })
    const { result } = executeOp(start.doc, 'adjust_subject', { part: 'stem', op: 'nudge', dx: 28, dy: -36 })
    const hints = (result as { hints?: string[] }).hints
    assert.ok(hints?.some((line) => line.includes('adjust_subject part=stem op=attach')))
  })
})
