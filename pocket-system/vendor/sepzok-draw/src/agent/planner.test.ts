import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { emptyDoc } from '../doc/ops.ts'
import { applyLocalSteps, planLocal } from './planner.ts'

describe('local planner', () => {
  it('builds a red circle icon', () => {
    const doc = emptyDoc({ width: 32, height: 32 })
    const steps = planLocal('圆形红图标', doc)
    assert.ok(steps.length)
    const out = applyLocalSteps(doc, steps)
    assert.ok(out.doc.layers.some((l) => l.shapes.some((s) => s.kind === 'ellipse')))
    assert.match(out.logs.join(','), /圆形/)
  })

  it('fails silently to empty steps when unknown', () => {
    assert.deepEqual(planLocal('做一张赛博朋克海报', emptyDoc()), [])
  })
})
