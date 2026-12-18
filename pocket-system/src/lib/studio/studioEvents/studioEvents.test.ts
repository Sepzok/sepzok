import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { isCreateExecuteRequested, isCreatePlanConfirmed } from '../createPlan.ts'
import {
  STUDIO_EVENT_CATALOG,
  StudioEventError,
  applyHostAdoptOnApp,
  applyHostDismissOnApp,
  emitHostContinue,
  emitModelAsk,
  emitModelPlanGate,
  emitStudioEvent,
  hostActionForAskChip,
  studioPlanGateAction,
} from './index.ts'

const here = dirname(fileURLToPath(import.meta.url))

const usablePlan = {
  goal: '记花销',
  items: [
    { id: 'a', label: '记一笔', status: 'todo' as const },
    { id: 'b', label: '看合计', status: 'todo' as const },
  ],
  revision: 1,
  updatedAt: 1,
}

describe('studio event catalog', () => {
  it('matches the shared JSON and stays open (ids are data)', () => {
    const json = JSON.parse(
      readFileSync(join(here, 'catalog.json'), 'utf8'),
    ) as { actions: { id: string }[] }
    assert.deepEqual(
      json.actions.map((row) => row.id),
      STUDIO_EVENT_CATALOG.map((row) => row.id),
    )
    assert.ok(STUDIO_EVENT_CATALOG.some((row) => row.id === 'studio.app.modify'))
    assert.ok(STUDIO_EVENT_CATALOG.some((row) => row.id === 'studio.app.make'))
  })

  it('model tools and host buttons emit the remaining catalog ids', () => {
    const gate = readFileSync(
      join(here, '../../agent/tools/execute/gateTools.ts'),
      'utf8',
    )
    const scene = readFileSync(
      join(here, '../../agent/tools/execute/planTools.ts'),
      'utf8',
    )
    const files = readFileSync(
      join(here, '../../agent/tools/execute/fileTools.ts'),
      'utf8',
    )
    assert.match(gate, /emitModelAsk\(/)
    assert.match(gate, /purpose === 'plan'/)
    assert.doesNotMatch(
      gate.slice(gate.indexOf("if (purpose === 'plan')"), gate.indexOf('workspace.liveAsk = null')),
      /emitModelAsk/,
    )
    assert.match(scene, /emitModelPlanGate\(hadUsablePlan/)
    assert.match(scene, /next !== current && hasUsableCreatePlan\(next\)/)
    assert.match(files, /isPlanRunPath\(path\) && hasUsableCreatePlan/)
    assert.match(files, /emitModelPlanGate\(hadUsablePlan/)
    assert.doesNotMatch(files, /isPlanDocPath\(path\) && hasUsableCreatePlan/)
    const kotlinRoot = join(
      here,
      '../../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio',
    )
    const kotlinExec = readFileSync(join(kotlinRoot, 'StudioAgentToolExec.kt'), 'utf8')
    const kotlinPlan = readFileSync(join(kotlinRoot, 'StudioExtraPlanTools.kt'), 'utf8')
    assert.match(kotlinExec, /StudioEventReduce\.emitModelAsk\(\)/)
    assert.match(kotlinExec, /StudioPlanFiles\.isRun\(path\)/)
    assert.match(kotlinPlan, /StudioEventReduce\.emitModelPlan\(/)
    assert.doesNotMatch(
      kotlinExec.slice(
        kotlinExec.indexOf('if (purpose == "plan")'),
        kotlinExec.indexOf('workspace.liveQuestion = null'),
      ),
      /emitModelAsk/,
    )
  })
})

describe('studio event emit', () => {
  it('rejects unknown ids and user-text sources', () => {
    assert.throws(
      () =>
        emitStudioEvent(
          { action: 'studio.not-a-real-action', from: 'host' },
          { createPlan: usablePlan },
        ),
      StudioEventError,
    )
    assert.throws(
      () =>
        emitStudioEvent(
          { action: 'studio.app.make', from: 'model' },
          { createPlan: usablePlan },
        ),
      /cannot be emitted by model/,
    )
  })

  it('make from a host button confirms a usable plan; typed exact option equals chip', () => {
    const made = emitStudioEvent(
      { action: 'studio.app.make', from: 'host' },
      { createPlan: usablePlan, name: '花销' },
      42,
    )
    assert.equal(isCreatePlanConfirmed(made.createPlan), true)
    assert.equal(made.hint, 'make')
    assert.equal(
      hostActionForAskChip({
        answer: '开始做',
        options: ['开始做', '再改改'],
        optionActions: ['studio.app.make', 'studio.ask.dismiss'],
      }),
      'studio.app.make',
    )
    assert.equal(
      hostActionForAskChip({
        chipId: 'resume',
        answer: '开始做',
        options: ['开始做', '再改改'],
        optionActions: ['studio.app.make', 'studio.ask.dismiss'],
      }),
      'studio.app.make',
    )
    assert.equal(
      hostActionForAskChip({
        answer: '再改改',
        options: ['开始做', '再改改'],
        optionActions: ['studio.app.make', 'studio.ask.dismiss'],
      }),
      'studio.ask.dismiss',
    )
  })

  it('does not treat free prose or accept chips as host make', () => {
    assert.equal(
      hostActionForAskChip({
        chipId: 'resume',
        answer: '把合计放到顶部',
        options: ['开始做', '再改改'],
        optionActions: ['studio.app.make', 'studio.ask.dismiss'],
      }),
      null,
    )
    assert.equal(
      hostActionForAskChip({
        answer: '开始做',
        options: ['开始做', '再改改'],
      }),
      null,
    )
    assert.equal(
      hostActionForAskChip({
        chipId: 'accept',
        answer: '开始做',
        options: ['开始做', '再改改'],
        optionActions: ['studio.app.make', 'studio.ask.dismiss'],
      }),
      null,
    )
  })

  it('modify opens execute without needing a second confirm', () => {
    const thin = {
      goal: '记花销',
      items: [{ id: 'a', label: '记一笔', status: 'todo' as const }],
      revision: 1,
      updatedAt: 1,
    }
    const got = emitStudioEvent(
      { action: 'studio.app.modify', from: 'host' },
      { createPlan: thin },
      9,
    )
    assert.equal(isCreateExecuteRequested(got.createPlan), true)
    assert.equal(got.hint, 'modify')
  })

  it('quote tap is a host event', () => {
    const got = emitStudioEvent(
      {
        action: 'studio.spec.quote',
        from: 'host',
        payload: { label: '看合计' },
      },
      {},
    )
    assert.equal(got.quote?.source, 'spec')
    assert.equal(got.quote?.label, '看合计')
  })

  it('plan quote tap locates a row by item id when labels collide', () => {
    const first = emitStudioEvent(
      {
        action: 'studio.plan.quote',
        from: 'host',
        payload: {
          label: '输入时长数字',
          kind: 'item',
          groupId: 'convert',
          itemId: 'i1',
          index: 1,
          groupTitle: '换算页',
        },
      },
      {},
    )
    const second = emitStudioEvent(
      {
        action: 'studio.plan.quote',
        from: 'host',
        payload: {
          label: '输入时长数字',
          kind: 'item',
          groupId: 'convert',
          itemId: 'i2',
          index: 2,
          groupTitle: '换算页',
        },
      },
      { quote: first.quote },
    )
    assert.equal(second.quote?.source, 'plan')
    assert.equal(second.quote?.label, '输入时长数字')
    assert.equal(second.quote?.target?.kind, 'item')
    if (second.quote?.target?.kind === 'item') {
      assert.equal(second.quote.target.itemId, 'i2')
      assert.equal(second.quote.target.index, 2)
    }
  })

  it('dismiss, continue, adopt, ask, and plan gates go through the catalog', () => {
    const dismissed = applyHostDismissOnApp({
      pendingAsk: { question: '按这份计划开始做？', options: ['开始做', '再改改'] },
    })
    assert.equal(dismissed.pendingAsk, null)
    assert.equal(
      emitStudioEvent(
        { action: 'studio.ask.dismiss', from: 'host' },
        { pendingAsk: { question: 'x' } },
      ).loop,
      'resume',
    )
    assert.throws(
      () =>
        emitStudioEvent(
          { action: 'studio.ask.dismiss', from: 'model' },
          {},
        ),
      /cannot be emitted by model/,
    )

    assert.equal(emitHostContinue({}).loop, 'continue')
    assert.throws(
      () =>
        emitStudioEvent(
          { action: 'studio.run.continue', from: 'model' },
          {},
        ),
      /cannot be emitted by model/,
    )

    const adopted = applyHostAdoptOnApp(
      { createPlan: undefined },
      '气球负压收集。按住吸气，松手下沉',
    )
    assert.equal(adopted.createPlan, undefined)
    assert.equal(adopted.createPlan?.confirmedAt, undefined)
    assert.equal(adopted.createPlan?.executeRequestedAt, undefined)
    assert.throws(
      () =>
        emitStudioEvent(
          { action: 'studio.idea.adopt', from: 'model' },
          {},
        ),
      /cannot be emitted by model/,
    )

    assert.equal(emitModelAsk({}).loop, 'pause')
    assert.throws(
      () => emitStudioEvent({ action: 'studio.ask', from: 'host' }, {}),
      /cannot be emitted by host/,
    )

    assert.equal(studioPlanGateAction(false), 'studio.plan.write')
    assert.equal(studioPlanGateAction(true), 'studio.plan.revise')
    assert.equal(emitModelPlanGate(false, { createPlan: usablePlan }).createPlan?.goal, '记花销')
    assert.equal(emitModelPlanGate(true, { createPlan: usablePlan }).createPlan?.goal, '记花销')
    assert.throws(
      () =>
        emitStudioEvent(
          { action: 'studio.plan.write', from: 'host' },
          { createPlan: usablePlan },
        ),
      /cannot be emitted by host/,
    )
  })
})
