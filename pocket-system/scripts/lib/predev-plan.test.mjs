import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PREDEV_STEPS, planPredev } from './predev-plan.mjs'

describe('predev-plan', () => {
  it('skips every step when sentinels exist', () => {
    const plan = planPredev({
      root: '/repo',
      existsFn: () => true,
    })
    assert.equal(plan.length, PREDEV_STEPS.length)
    assert.deepEqual(
      plan.map((s) => s.run),
      PREDEV_STEPS.map(() => false),
    )
    assert.ok(plan.every((s) => s.missing.length === 0))
  })

  it('runs only the step whose sentinel is missing', () => {
    const plan = planPredev({
      root: '/repo',
      existsFn: (p) => !p.endsWith('builtin-kit.generated.js'),
    })
    const byId = Object.fromEntries(plan.map((s) => [s.id, s]))
    assert.equal(byId.packages.run, false)
    assert.equal(byId.constraints.run, false)
    assert.equal(byId['asset-kits'].run, true)
    assert.equal(byId['sherpa-wasm'].run, false)
    assert.deepEqual(byId['asset-kits'].missing, [
      'src/lib/assetKits/builtin-kit.generated.js',
    ])
    assert.deepEqual(byId['asset-kits'].args, ['--no-generate'])
  })

  it('force runs all steps even when files exist', () => {
    const plan = planPredev({
      root: '/repo',
      force: true,
      existsFn: () => true,
    })
    assert.ok(plan.every((s) => s.run))
    assert.ok(plan.every((s) => s.missing.length === 0))
  })

  it('asset-kits never opts into generators', () => {
    const step = PREDEV_STEPS.find((s) => s.id === 'asset-kits')
    assert.ok(step)
    assert.deepEqual(step.args, ['--no-generate'])
  })
})
