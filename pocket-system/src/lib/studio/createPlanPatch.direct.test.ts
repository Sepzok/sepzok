import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  createPlanPatchFromBrief,
  nextItemId,
} from './createPlanPatch.ts'

describe('nextItemId', () => {
  it('keeps a free id and suffixes a taken one', () => {
    const used = new Set<string>()
    assert.equal(nextItemId(used, 'alpha'), 'alpha')
    used.add('alpha')
    assert.equal(nextItemId(used, 'alpha'), 'alpha-2')
    used.add('alpha-2')
    assert.equal(nextItemId(used, 'alpha'), 'alpha-3')
  })

  it('numbers ids by set size when no hint survives sanitizing', () => {
    assert.equal(nextItemId(new Set(['x', 'y']), ''), 'i3')
  })
})

describe('createPlanPatchFromBrief', () => {
  it('uses the first line as the goal and the rest as todo items', () => {
    const patch = createPlanPatchFromBrief('做记账应用\n- 记录支出\n- 按月统计')
    assert.equal(patch.goal, '做记账应用')
    assert.deepEqual(
      (patch.items as Array<{ label: string; status: string }>).map((i) => i.label),
      ['记录支出', '按月统计'],
    )
    assert.equal(patch.replace, true)
  })

  it('turns a one-line brief into a single item', () => {
    const patch = createPlanPatchFromBrief('做一个倒计时')
    assert.equal(patch.items?.length, 1)
  })

  it('returns an empty patch for blank or too-short input', () => {
    assert.deepEqual(createPlanPatchFromBrief(''), {})
    assert.deepEqual(createPlanPatchFromBrief('a\n\n-'), {})
  })
})
