import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { createEmptyApp } from '../db.ts'
import { createWorkspace, executeTool } from '../agent/tools.ts'
import { loadPromoReplayFixture } from './createReplay.ts'
import {
  createPlanFinishItemsBlock,
  createPlanIconFinishBlock,
  createPlanIconTickStatus,
  isCreatePlanIconReady,
} from './createPlan.ts'
import '../appIcons/catalog.ts'

const memory = new Map<string, string>()

before(() => {
  if (typeof globalThis.location === 'undefined') {
    Object.defineProperty(globalThis, 'location', {
      value: { hostname: 'localhost', search: '' },
      configurable: true,
    })
  }
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
  })
})

describe('promo-s2-whack Lucide icon', () => {
  it('keeps hammer on the plan without a prior icon cache hydrate', async () => {
    const fx = await loadPromoReplayFixture('promo-s2-whack')
    const files = createEmptyApp('单词打地鼠').files
    const ws = createWorkspace(files, {
      name: '单词打地鼠',
      description: '',
      entry: 'index.html',
    })
    ws.lastUserPrompt =
      '把词表做成打地鼠，地鼠举中文，点对的英文，三分钟停，结束列出打中与错词。不联网。'

    const planTurns = fx.promo!.turns.filter((t) =>
      t.toolCalls.some((c) => c.name === 'update_create_plan'),
    )
    assert.ok(planTurns.length >= 2, 'promo-s2-whack must have initial plan and completion tick')
    const planCall = planTurns[0]!.toolCalls.find((c) => c.name === 'update_create_plan')!
    const planned = await executeTool(ws, {
      id: 't-plan',
      name: 'update_create_plan',
      arguments:
        typeof planCall.arguments === 'string'
          ? planCall.arguments
          : JSON.stringify(planCall.arguments),
    })
    assert.equal(planned.isError, undefined, String(planned.content))
    assert.equal(ws.meta.createPlan?.icon?.id, 'hammer')
    assert.equal(ws.meta.icon?.id, 'hammer')
    assert.equal(isCreatePlanIconReady(ws.meta.createPlan?.icon), true)
    assert.equal(createPlanIconTickStatus(ws.meta.createPlan), 'done')
    assert.equal(createPlanIconFinishBlock(ws.meta.createPlan), false)

    const finalPlanTurn = planTurns.at(-1)!
    for (const tc of finalPlanTurn.toolCalls) {
      const res = await executeTool(ws, {
        id: `t-final-${tc.name}`,
        name: tc.name,
        arguments:
          typeof tc.arguments === 'string'
            ? tc.arguments
            : JSON.stringify(tc.arguments),
      })
      assert.equal(res.isError, undefined, String(res.content))
    }
    assert.equal(ws.meta.createPlan?.icon?.id, 'hammer')
    assert.equal(createPlanFinishItemsBlock(ws.meta.createPlan), false)
    assert.equal(createPlanIconFinishBlock(ws.meta.createPlan), false)
  })
})
