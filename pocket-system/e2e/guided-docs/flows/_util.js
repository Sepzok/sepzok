// @ts-check
/**
 * Shared helpers for pocket guided flows (test runner + TND Hub).
 *
 * Click itself does not capture. before/after (or frameOnly) are still points.
 */

/**
 * @typedef {{
 *   actionId: string,
 *   type?: string,
 *   title: string,
 *   description?: string,
 *   captureStill?: boolean,
 *   run: (page: import('playwright').Page, session: any, state: any) => Promise<any>
 * }} StepActionDef
 *
 * @typedef {{ __guidedActions: true, actions: StepActionDef[] }} GuidedStepActions
 */

/**
 * @param {StepActionDef[]} actions
 * @returns {GuidedStepActions}
 */
function defineActions(actions) {
  if (!Array.isArray(actions) || !actions.length) {
    throw new Error('defineActions: need a non-empty actions array')
  }
  const seen = new Set()
  for (let i = 0; i < actions.length; i += 1) {
    const a = actions[i]
    if (!a || typeof a !== 'object' || !a.actionId || typeof a.run !== 'function') {
      throw new Error(`defineActions: invalid action at index ${i}`)
    }
    if (seen.has(a.actionId)) {
      throw new Error(`defineActions: duplicate actionId ${a.actionId}`)
    }
    seen.add(a.actionId)
  }
  return { __guidedActions: true, actions }
}

/** @param {any} x */
function isGuidedActions(x) {
  return Boolean(x && x.__guidedActions === true && Array.isArray(x.actions))
}

function cursorFrom(r) {
  return { cursor: { x: r?.x ?? 0, y: r?.y ?? 0 } }
}

async function runMove(session, page, target, opts) {
  const r = await session.docClick(page, target, {
    label: opts.label,
    style: opts.style || 'emphasis',
    click: false,
    moveMs: opts.moveMs,
    dwellMs: opts.dwellMs,
  })
  return cursorFrom(r)
}

async function runClick(session, page, target, opts) {
  const r = await session.docClick(page, target, {
    label: opts.label,
    style: opts.style || 'emphasis',
    moveMs: 0,
    dwellMs: 80,
  })
  return cursorFrom(r)
}

/**
 * @param {{
 *   beforeTitle: string,
 *   clickTitle: string,
 *   afterTitle: string,
 *   afterCaptureStill?: boolean,
 *   getTarget: (page: any, session: any, state: any) => any,
 *   getAfterTarget?: (page: any, session: any, state: any) => any,
 *   label?: string,
 *   afterLabel?: string,
 *   prep?: (page: any, session: any, state: any) => Promise<void>,
 *   afterWait?: (page: any, session: any, state: any) => Promise<void>,
 *   beforeId?: string,
 *   clickId?: string,
 *   afterId?: string,
 * }} opts
 */
function clickBracket(opts) {
  const beforeId = opts.beforeId || 'before'
  const clickId = opts.clickId || 'click'
  const afterId = opts.afterId || 'after'
  return defineActions([
    {
      actionId: beforeId,
      type: 'move',
      title: opts.beforeTitle,
      captureStill: true,
      run: async (page, session, state) => {
        if (opts.prep) await opts.prep(page, session, state)
        const target = await opts.getTarget(page, session, state)
        return runMove(session, page, target, {
          label: opts.label || opts.beforeTitle,
        })
      },
    },
    {
      actionId: clickId,
      type: 'click',
      title: opts.clickTitle,
      run: async (page, session, state) => {
        const target = await opts.getTarget(page, session, state)
        return runClick(session, page, target, {
          label: opts.label || opts.clickTitle,
        })
      },
    },
    {
      actionId: afterId,
      type: 'move',
      title: opts.afterTitle,
      captureStill: opts.afterCaptureStill !== false,
      run: async (page, session, state) => {
        if (opts.afterWait) await opts.afterWait(page, session, state)
        const getter = opts.getAfterTarget || opts.getTarget
        const target = await getter(page, session, state)
        return runMove(session, page, target, {
          label: opts.afterLabel || opts.afterTitle,
        })
      },
    },
  ])
}

function frameOnly(opts) {
  return defineActions([
    {
      actionId: opts.actionId || 'frame',
      type: 'move',
      title: opts.title,
      description: opts.description,
      captureStill: true,
      run: async (page, session, state) => {
        if (opts.prep) await opts.prep(page, session, state)
        const target = await opts.getTarget(page, session, state)
        return runMove(session, page, target, { label: opts.label || opts.title })
      },
    },
  ])
}

/**
 * @param {string} flowId
 * @param {string} stepId
 * @param {any} step
 */
function requireStepActions(flowId, stepId, step) {
  if (!isGuidedActions(step)) {
    throw new Error(`${flowId}/${stepId}: expected defineActions(...)`)
  }
  return step.actions
}

function actionsToMeta(actions) {
  return actions.map((a) => ({
    actionId: a.actionId,
    type: a.type || 'custom',
    title: a.title,
    description: a.description,
    captureStill: a.captureStill === true,
  }))
}

function visibleLoc(target, page) {
  const loc =
    target && typeof target.click === 'function' ? target : page.locator(target)
  return loc.filter({ visible: true }).first()
}

function makeTestSession() {
  return {
    async docClick(page, target, opts = {}) {
      const loc = visibleLoc(target, page)
      await loc.waitFor({ state: 'visible', timeout: 20_000 })
      if (opts.click !== false) {
        await loc.click()
      }
      const box = await loc.boundingBox().catch(() => null)
      return { x: box?.x ?? 0, y: box?.y ?? 0 }
    },
    definePlan() {},
  }
}

function bindStillPlan(session, page, state, stepMeta, steps, scenarioId) {
  const sid = scenarioId || 'guided'
  session.definePlan(
    stepMeta.map((meta) => {
      const actionDefs = requireStepActions(sid, meta.stepId, steps[meta.stepId])
      return {
        stepId: meta.stepId,
        title: meta.title,
        chapterId: meta.chapterId,
        defaultLabel: meta.title,
        defaultBadge: '演示',
        description: meta.description,
        actions: actionDefs.map((a) => ({
          actionId: a.actionId,
          type: a.type || 'custom',
          title: a.title,
          description: a.description,
          captureStill: a.captureStill === true,
          run: async () => a.run(page, session, state),
        })),
      }
    }),
  )
}

/**
 * Test channel: run the same actions without writing doc_assets.
 * @param {import('playwright').Page} page
 * @param {{
 *   prepareState: (page: any, session: any, ctx: any) => Promise<any>,
 *   stepMeta: { stepId: string }[],
 *   steps: Record<string, GuidedStepActions>,
 *   id?: string,
 * }} flow
 * @param {any} ctx
 */
async function runFlowActions(page, flow, ctx) {
  const session = makeTestSession()
  const state = await flow.prepareState(page, session, ctx)
  for (const meta of flow.stepMeta) {
    const actions = requireStepActions(flow.id || 'flow', meta.stepId, flow.steps[meta.stepId])
    for (const action of actions) {
      await action.run(page, session, state)
    }
  }
  if (typeof flow.assert === 'function') {
    await flow.assert(page, ctx, state)
  }
  return state
}

module.exports = {
  defineActions,
  isGuidedActions,
  clickBracket,
  frameOnly,
  runMove,
  runClick,
  requireStepActions,
  actionsToMeta,
  makeTestSession,
  bindStillPlan,
  runFlowActions,
}
