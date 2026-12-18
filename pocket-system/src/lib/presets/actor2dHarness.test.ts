import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadPose } from './actor2d-harness/loadPose.ts'
import { loadFixtures, runFixtures } from './actor2d-harness/run.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('actor2d harness', () => {
  it('runner source has no hardcoded acceptance names', () => {
    const src = readFileSync(join(here, 'actor2d-harness/run.ts'), 'utf8')
    for (const banned of ['idle', 'tap', 'AngleX', 'demo.hero', 'head']) {
      assert.equal(
        src.includes(`'${banned}'`) || src.includes(`"${banned}"`),
        false,
        `run.ts 不得把 ${banned} 写成断言常量`,
      )
    }
  })

  it('pose helpers follow roles and looping motions from the bundle', () => {
    const pose = loadPose()
    const fixture = loadFixtures().find((row) => row.id === 'wave2-roles')
    assert.ok(fixture)
    assert.equal(pose.firstLoopingMotion(fixture.bundle), 'breathe')
    assert.deepEqual(pose.paramsByRole(fixture.bundle, 'lookX'), ['gazeH'])
    assert.deepEqual(pose.paramsByRole(fixture.bundle, 'lookY'), ['gazeV'])
    assert.equal(pose.tapMotionName(fixture.bundle), 'onceNod')
    assert.deepEqual(pose.listMotions(fixture.bundle), ['breathe', 'onceNod'])
  })

  it('physics is reproducible with a fixed dt', () => {
    const pose = loadPose()
    const fixture = loadFixtures().find((row) => row.id === 'wave5-physics')
    assert.ok(fixture)
    const input = {
      params: { swayIn: 18 },
      physicsSteps: 8,
      physicsDt: 1 / 60,
    }
    const a = pose.evaluate(fixture.bundle, input) as {
      bones: { tassel: { rotation: number } }
    }
    const b = pose.evaluate(fixture.bundle, input) as {
      bones: { tassel: { rotation: number } }
    }
    assert.equal(a.bones.tassel.rotation, b.bones.tassel.rotation)
    assert.ok(Math.abs(a.bones.tassel.rotation) > 1e-6)
  })

  it('runs every fixture case', () => {
    const results = runFixtures()
    assert.ok(results.length >= 18)
    const failed = results.filter((row) => !row.ok)
    assert.deepEqual(
      failed,
      [],
      failed
        .map((row) => `${row.fixtureId}/${row.caseId}: ${row.errors.join('; ')}`)
        .join('\n'),
    )
  })
})
