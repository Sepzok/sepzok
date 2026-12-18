import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyCreatePlanUpdate,
  createPlanPatchFromToolArgs,
} from './createPlan.ts'
import {
  serializeAppSpecMarkdown,
  serializeCreatePlanMarkdown,
} from './createPlanMarkdown.ts'
import { PLAN_SPEC_PATH, planRunPath } from './planFiles.ts'
import {
  createPlanArchiveBrowsable,
  listCreatePlanArchive,
  PLAN_VERSION_CAP,
  prunePlanEditionFiles,
  restorePlanFromArchive,
} from './planArchive.ts'
import { persistCreatePlanFile } from './planSync.ts'

function samplePlan(edition: number, firstLabel: string) {
  const plan = applyCreatePlanUpdate(
    null,
    createPlanPatchFromToolArgs({
      name: '记花销',
      plan: [firstLabel, '看合计'],
    }),
  )
  plan.edition = edition
  return plan
}

describe('listCreatePlanArchive', () => {
  it('keeps the live plan as current and does not treat first-edition spec as a second document', () => {
    const plan = samplePlan(1, '加一笔')
    const spec = {
      name: '记花销',
      purpose: '随手记下花销',
      features: ['加一笔'],
    }
    const files = {
      [planRunPath(1)]: serializeCreatePlanMarkdown(plan),
      [PLAN_SPEC_PATH]: serializeAppSpecMarkdown(spec),
    }
    const archive = listCreatePlanArchive(files, plan, spec)
    assert.equal(archive.currentEdition, 1)
    assert.equal(archive.current.plan, plan)
    assert.equal(archive.history.length, 0)
    assert.equal(archive.spec, null)
    assert.deepEqual(createPlanArchiveBrowsable(archive), [])
  })

  it('lists older task plans without a separate plan.md blueprint entry', () => {
    const current = samplePlan(2, '按月翻页')
    const past = samplePlan(1, '加一笔')
    const spec = {
      name: '记花销',
      purpose: '随手记下花销',
      features: ['加一笔', '看合计'],
    }
    const snapshot = JSON.stringify(current)
    const files = {
      [planRunPath(1)]: serializeCreatePlanMarkdown(past),
      [planRunPath(2)]: serializeCreatePlanMarkdown(current),
      [PLAN_SPEC_PATH]: serializeAppSpecMarkdown(spec),
    }
    const archive = listCreatePlanArchive(files, current, spec)
    assert.equal(JSON.stringify(current), snapshot)
    assert.equal(archive.currentEdition, 2)
    assert.equal(archive.current.plan, current)
    assert.equal(archive.history.length, 1)
    assert.equal(archive.history[0]?.edition, 1)
    assert.equal(archive.history[0]?.current, false)
    assert.equal(archive.history[0]?.plan?.items[0]?.label, '加一笔')
    assert.equal(archive.spec, null)
    const browsable = createPlanArchiveBrowsable(archive)
    assert.equal(browsable.length, 1)
    assert.equal(browsable[0]?.kind, 'plan')
    assert.ok(!browsable.some((row) => row.kind === 'plan' && row.current))
  })

  it('hides an empty spec even on later editions and skips blank history files', () => {
    const current = samplePlan(2, '按月翻页')
    const files = {
      [planRunPath(1)]: '   ',
      [planRunPath(2)]: serializeCreatePlanMarkdown(current),
      [PLAN_SPEC_PATH]: serializeAppSpecMarkdown({ name: '' }),
    }
    const archive = listCreatePlanArchive(files, current, { name: '' })
    assert.equal(archive.history.length, 0)
    assert.equal(archive.spec, null)
    assert.deepEqual(createPlanArchiveBrowsable(archive), [])
  })

  it('can browse the first edition after a bumped persist keeps both files', () => {
    const past = samplePlan(1, '加一笔')
    past.editionSealedAt = 9
    const current = applyCreatePlanUpdate(
      past,
      createPlanPatchFromToolArgs({ plan: ['按月翻页', '看合计'] }),
    )
    const spec = {
      name: '记花销',
      purpose: '随手记下花销',
      features: ['加一笔', '看合计'],
    }
    const files = {
      ...persistCreatePlanFile({}, current, past),
      [PLAN_SPEC_PATH]: serializeAppSpecMarkdown(spec),
    }
    const archive = listCreatePlanArchive(files, current, spec)
    assert.equal(archive.currentEdition, 2)
    assert.equal(archive.history[0]?.edition, 1)
    assert.equal(archive.history[0]?.plan?.items[0]?.label, '加一笔')
    assert.equal(archive.spec, null)
    const browsable = createPlanArchiveBrowsable(archive)
    assert.equal(browsable.length, 1)
    assert.equal(browsable.some((row) => row.kind === 'spec'), false)
    assert.equal(
      browsable.some((row) => row.kind === 'plan' && row.edition === 1),
      true,
    )
  })

  it('prunes plan edition files beyond the 8-version cap while keeping the current edition', () => {
    const files: Record<string, string> = { 'index.html': '<p>app</p>' }
    for (let n = 1; n <= 10; n += 1) {
      files[planRunPath(n)] = serializeCreatePlanMarkdown(samplePlan(n, `步骤${n}`))
    }
    const pruned = prunePlanEditionFiles(files, 10)
    const remaining = Object.keys(pruned).filter((p) => p.startsWith('plans/'))
    assert.equal(remaining.length, PLAN_VERSION_CAP)
    assert.equal(pruned[planRunPath(1)], undefined)
    assert.equal(pruned[planRunPath(2)], undefined)
    assert.ok(pruned[planRunPath(3)])
    assert.ok(pruned[planRunPath(10)])
    assert.equal(pruned['index.html'], '<p>app</p>')
  })

  it('restores an older plan as a new live edition without overwriting the current archive', () => {
    const older = samplePlan(1, '加一笔')
    const current = samplePlan(3, '按月翻页')
    current.editionSealedAt = 99
    const restored = restorePlanFromArchive(current, older, 1234)
    assert.equal(restored.edition, 4)
    assert.equal(restored.editionSealedAt, undefined)
    assert.equal(restored.editionRewritePending, undefined)
    assert.equal(restored.items[0]?.label, '加一笔')

    const files = persistCreatePlanFile(
      { [planRunPath(1)]: serializeCreatePlanMarkdown(older) },
      restored,
      current,
    )
    assert.ok(files[planRunPath(1)])
    assert.ok(files[planRunPath(3)])
    assert.ok(files[planRunPath(4)])
  })
})
