import { readStudioAgentRunSource, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  resolveAnswerableAsk,
  resolveStudioProgressGate,
  shouldShowProgressGateAsk,
} from './progressGate.ts'

const LAYOUT_FILES = {
  'index.html': '<main id="app"><h1>系统快照</h1><button>开始</button></main>',
}

describe('resolveStudioProgressGate', () => {
  it('answers a live pending ask and does not synthesize a layout ask', () => {
    setLocaleForTests('zh-CN')
    const tr = (key: string) => key
    const pending = {
      question: '要浅色还是深色？',
      purpose: 'choice' as const,
      options: ['浅色', '深色'],
    }
    const gate = resolveStudioProgressGate(
      {
        name: '周期悦色板',
        pendingAsk: pending,
        files: LAYOUT_FILES,
      },
      tr,
    )
    assert.equal(gate.kind, 'ask')
    if (gate.kind !== 'ask') return
    assert.equal(gate.source, 'pending')
    assert.equal(gate.ask.question, '要浅色还是深色？')
    assert.equal(gate.ask.purpose, 'choice')
    assert.equal(resolveAnswerableAsk({ pendingAsk: pending }, tr)?.question, pending.question)
    assert.equal(
      resolveAnswerableAsk({ pendingAsk: null, files: LAYOUT_FILES }, tr),
      null,
    )
  })

  it('offers continue when no pending ask is open', () => {
    setLocaleForTests('zh-CN')
    const tr = (key: string) => key
    const open = resolveStudioProgressGate(
      {
        pendingAsk: null,
        pendingContinue: { reason: 'incomplete', stoppedAt: 1 },
        files: LAYOUT_FILES,
      },
      tr,
    )
    assert.equal(open.kind, 'continue')
    if (open.kind !== 'continue') return
    assert.equal(open.pending.reason, 'incomplete')
    const errorOnly = resolveStudioProgressGate(
      {
        pendingContinue: { reason: 'error', stoppedAt: 1 },
      },
      tr,
    )
    assert.equal(errorOnly.kind, 'continue')
  })

  it('does not offer continue while an empty-starter plan waits for confirm', async () => {
    setLocaleForTests('zh-CN')
    const { EMPTY_STARTER_ATTR } = await import('./emptyStarter.ts')
    const {
      applyCreatePlanUpdate,
      createPlanPatchFromToolArgs,
      seedCreatePlan,
    } = await import('./createPlan.ts')
    const files = {
      'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>呼吸节奏</h1><p>hint</p></main>`,
    }
    const plan = applyCreatePlanUpdate(
      seedCreatePlan({ text: '跟着圆圈呼吸' }),
      createPlanPatchFromToolArgs({
        plan: ['一个大圆圈跟着节奏放大缩小', '圆圈中间显示吸气和秒数'],
      }),
    )
    const gate = resolveStudioProgressGate(
      {
        pendingAsk: null,
        pendingContinue: { reason: 'incomplete', stoppedAt: 1 },
        files,
        createPlan: plan,
      },
      (key: string) => key,
    )
    assert.equal(gate.kind, 'none')
    const afterShip = resolveStudioProgressGate(
      {
        pendingContinue: { reason: 'incomplete', stoppedAt: 1 },
        files: LAYOUT_FILES,
        createPlan: plan,
      },
      (key: string) => key,
    )
    assert.equal(afterShip.kind, 'continue')
  })

  it('does not reconstruct a host layout ask from files', () => {
    setLocaleForTests('zh-CN')
    const tr = (key: string) => key
    const missing = resolveStudioProgressGate(
      { pendingAsk: null, files: LAYOUT_FILES },
      tr,
    )
    assert.equal(missing.kind, 'none')
    const src = readFileSync(new URL('./progressGate.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(src, /synthesizeLayoutProgressAsk/)
    assert.doesNotMatch(src, /source: 'layout'/)
    assert.doesNotMatch(src, /CREATE_LAYOUT_STAY_HINT/)
    assert.match(src, /waitingForCreatePlanConfirm\(app\.files, app\.createPlan\)/)
  })

  it('hides a pending ask in the dock bar when HUD already shows it', () => {
    const ask = {
      kind: 'ask' as const,
      source: 'pending' as const,
      ask: { question: '先试试', purpose: 'feedback' as const },
    }
    assert.equal(shouldShowProgressGateAsk(ask, false), false)
    assert.equal(
      shouldShowProgressGateAsk(ask, false, { hudAskVisible: true }),
      false,
    )
    const bar = readFileSync(
      fileURLToPath(
        new URL('../../views/studio/StudioProgressGateBar.tsx', import.meta.url),
      ),
      'utf8',
    )
    assert.match(bar, /shouldShowProgressGateAsk\(gate, busy, \{ hudAskVisible \}\)/)
    const view = readStudioViewSource()
    assert.match(view, /hudAskVisible=\{Boolean\(hudAsk && askPlacement\)\}/)
  })
})

describe('studio progress gate chrome', () => {
  it('keeps the dock bar on persisted gate state, not awaitingUser', () => {
    const view = readStudioViewSource()
    const panel = readFileSync(
      fileURLToPath(
        new URL('../../views/studio/StudioModifyPanel.tsx', import.meta.url),
      ),
      'utf8',
    )
    const compact = readFileSync(
      fileURLToPath(
        new URL('../../views/studio/StudioCompactHud.tsx', import.meta.url),
      ),
      'utf8',
    )
    const run = readStudioAgentRunSource()
    assert.match(view, /resolveStudioProgressGate\(app, tr\)/)
    assert.match(view, /continueBar=\{progressGateBar\}/)
    // 0a3c9027b retired the side rail, so the gate bar only rides on continueBar.
    assert.doesNotMatch(view, /statusExtra=\{progressGateBar\}/)
    assert.doesNotMatch(view, /pendingContinue && !busy && !awaitingUser/)
    assert.match(panel, /resolveStudioProgressGate\(app, tr\)/)
    assert.match(panel, /continueBar=\{showStatusOnly \? continueBar : null\}/)
    assert.match(panel, /\{!showStatusOnly \? continueBar : null\}/)
    assert.doesNotMatch(panel, /pendingContinue && !busy && !awaitingUser/)
    assert.doesNotMatch(compact, /!busy \? continueBar/)
    assert.match(compact, /\{continueBar\}/)
    const answerAt = run.indexOf('const answerAsk')
    const answerBody = run.slice(
      answerAt,
      run.indexOf('const dismissPendingContinue', answerAt),
    )
    assert.match(answerBody, /resolveAnswerableAsk\(h\.appRef\.current, h\.tr\)/)
    assert.match(answerBody, /hostActionForAskChip/)
    assert.match(answerBody, /resolveCreatePlanChatConfirmAskAnswer/)
    assert.match(answerBody, /pendingRedirectRef\.current/)
    assert.match(answerBody, /abortRef\.current\?\.abort\(\)/)
    assert.match(answerBody, /plan\.action !== 'resume'/)
    assert.doesNotMatch(answerBody, /layoutFill/)
    assert.doesNotMatch(answerBody, /confirmCreateLayout/)
  })
})
