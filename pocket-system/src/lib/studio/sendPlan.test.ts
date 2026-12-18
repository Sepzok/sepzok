import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LIGHT_APP_CONSTRAINT } from '../createGuide/catalog.ts'
import {
  createChoiceMessage,
  createImOpUser,
  hasUserChatTurns,
} from './createImTurns.ts'
import {
  STUDIO_IMAGE_ONLY_FALLBACK,
  STUDIO_IMAGE_ONLY_FALLBACK_EN,
  planStudioSend,
  shouldIgnoreStudioSend,
} from './sendPlan.ts'

const base = {
  raw: '做个计时器',
  imageCount: 0,
  locale: 'zh-CN' as const,
  pickerCustomActive: false,
  hasUserMessages: true,
  allowHeavy: false,
  createGuidePhase: null,
  awaitingUser: false,
  hasPendingAsk: false,
  hasPendingContinue: false,
}

describe('planStudioSend', () => {
  it('returns empty when there is no text or image', () => {
    assert.deepEqual(planStudioSend({ ...base, raw: '  ' }), { kind: 'empty' })
  })

  it('routes an awaiting ask to ask with image fallback', () => {
    const plan = planStudioSend({
      ...base,
      raw: '',
      imageCount: 1,
      awaitingUser: true,
      hasPendingAsk: true,
    })
    assert.equal(plan.kind, 'ask')
    assert.equal(plan.display, STUDIO_IMAGE_ONLY_FALLBACK)
    assert.equal(plan.text, '')
  })

  it('routes a pending ask even when awaitingUser state is stale', () => {
    const plan = planStudioSend({
      ...base,
      raw: '标题大一点',
      awaitingUser: false,
      hasPendingAsk: true,
    })
    assert.equal(plan.kind, 'ask')
  })

  it('keeps typed continue on the agent path with the original words', () => {
    for (const raw of ['继续', 'continue', '继续做一个天气']) {
      const plan = planStudioSend({
        ...base,
        raw,
        hasPendingContinue: true,
        pickerCustomActive: true,
        hasUserMessages: false,
      })
      assert.equal(plan.kind, 'agent', raw)
      assert.equal(plan.text, raw)
      assert.equal(plan.display, raw)
      assert.equal(plan.attachGuide, false)
      assert.doesNotMatch(plan.display, /Make a light local app/)
      assert.doesNotMatch(plan.display, /请做一个轻量本地应用/)
    }
  })

  it('keeps capture/annotate on the agent path even while asking', () => {
    const plan = planStudioSend({
      ...base,
      raw: '圈这里',
      asModify: true,
      skipCustomWrap: true,
      awaitingUser: true,
      hasPendingAsk: true,
      hasPendingContinue: true,
    })
    assert.equal(plan.kind, 'agent')
    assert.equal(plan.agentUserPrompt, '圈这里')
    assert.equal(plan.attachGuide, false)
  })

  it('does not attach the create-guide tail on a typed first send', () => {
    const plan = planStudioSend({
      ...base,
      hasUserMessages: false,
      createGuidePhase: 'awaitSend',
    })
    assert.equal(plan.kind, 'agent')
    assert.equal(plan.attachGuide, false)
    assert.equal(plan.agentUserPrompt, '做个计时器')
    assert.equal(plan.display, '做个计时器')
  })

  it('does not treat idea or prefs op turns as a reason to wrap or attach', () => {
    const hasUserMessages = hasUserChatTurns([
      createImOpUser('idea', '出个点子'),
      createImOpUser('prefs', '选偏好'),
      createImOpUser('brief', '开始制作'),
      createChoiceMessage({
        source: 'prefs',
        content: '浅色 简洁',
        snapshot: [{ id: 'surface', label: '浅色' }],
      }),
    ])
    assert.equal(hasUserMessages, false)
    const plan = planStudioSend({
      ...base,
      raw: '我们先聊聊记花销要不要分类',
      hasUserMessages,
      createGuidePhase: 'awaitSend',
    })
    assert.equal(plan.kind, 'agent')
    assert.equal(plan.attachGuide, false)
    assert.equal(plan.display, '我们先聊聊记花销要不要分类')
    assert.doesNotMatch(plan.display, /请做一个轻量本地应用/)
  })

  it('does not wrap a typed English goal', () => {
    const plan = planStudioSend({
      ...base,
      raw: 'Focus timer',
      locale: 'en',
      pickerCustomActive: true,
      hasUserMessages: false,
    })
    assert.equal(plan.kind, 'agent')
    assert.equal(plan.display, 'Focus timer')
    assert.doesNotMatch(plan.display, /Make a light local app/)
    assert.doesNotMatch(plan.display, /请做一个/)
  })

  it('uses the English image-only fallback', () => {
    const plan = planStudioSend({
      ...base,
      raw: '',
      imageCount: 1,
      locale: 'en',
      awaitingUser: true,
      hasPendingAsk: true,
    })
    assert.equal(plan.kind, 'ask')
    assert.equal(plan.display, STUDIO_IMAGE_ONLY_FALLBACK_EN)
  })

  it('does not wrap a lucky label or attach the build tail when skipGuide is on', () => {
    const plan = planStudioSend({
      ...base,
      raw: 'Suggest an idea',
      skipCustomWrap: true,
      skipGuide: true,
      pickerCustomActive: true,
      hasUserMessages: false,
    })
    assert.equal(plan.kind, 'agent')
    assert.equal(plan.display, 'Suggest an idea')
    assert.equal(plan.attachGuide, false)
    assert.equal(plan.agentUserPrompt, 'Suggest an idea')
    assert.doesNotMatch(plan.display, /请做一个轻量本地应用/)
    assert.equal(plan.agentUserPrompt.includes(LIGHT_APP_CONSTRAINT), false)
  })

  it('skipGuide wins over forceAttachGuide', () => {
    const plan = planStudioSend({
      ...base,
      raw: '出个点子',
      skipCustomWrap: true,
      skipGuide: true,
      forceAttachGuide: true,
      hasUserMessages: false,
    })
    assert.equal(plan.kind, 'agent')
    assert.equal(plan.attachGuide, false)
    assert.equal(plan.agentUserPrompt, '出个点子')
  })

  it('attaches the build tail only when start-making forces it', () => {
    const typed = planStudioSend({
      ...base,
      raw: 'Suggest an idea',
      skipCustomWrap: true,
      pickerCustomActive: true,
      hasUserMessages: false,
    })
    assert.equal(typed.kind, 'agent')
    assert.equal(typed.attachGuide, false)
    assert.equal(typed.agentUserPrompt, 'Suggest an idea')
  })

  it('can force the create-guide tail after a chat user turn is already recorded', () => {
    const skipped = planStudioSend({
      ...base,
      skipCustomWrap: true,
      hasUserMessages: true,
    })
    assert.equal(skipped.kind, 'agent')
    assert.equal(skipped.attachGuide, false)

    const forced = planStudioSend({
      ...base,
      skipCustomWrap: true,
      hasUserMessages: true,
      forceAttachGuide: true,
    })
    assert.equal(forced.kind, 'agent')
    assert.equal(forced.attachGuide, true)
    assert.ok(forced.agentUserPrompt.includes(LIGHT_APP_CONSTRAINT))

    const forcedEn = planStudioSend({
      ...base,
      raw: 'Make a timer',
      locale: 'en',
      skipCustomWrap: true,
      hasUserMessages: true,
      forceAttachGuide: true,
    })
    assert.equal(forcedEn.kind, 'agent')
    assert.match(forcedEn.agentUserPrompt, /previewable skeleton/)
    assert.doesNotMatch(forcedEn.agentUserPrompt, /先骨架/)
    assert.doesNotMatch(forcedEn.agentUserPrompt, /不要自建后端/)
  })

  it('drops only a blank draft with no image; busy never vetoes content', () => {
    const empty = planStudioSend({ ...base, raw: '  ' })
    assert.equal(shouldIgnoreStudioSend(empty), true)

    const text = planStudioSend({ ...base, raw: '继续' })
    assert.notEqual(text.kind, 'empty')
    assert.equal(shouldIgnoreStudioSend(text), false)

    const imageOnly = planStudioSend({ ...base, raw: '', imageCount: 1 })
    assert.notEqual(imageOnly.kind, 'empty')
    assert.equal(shouldIgnoreStudioSend(imageOnly), false)
  })
})

describe('studio send wiring', () => {
  it('never drops a non-empty plan because the run is busy', () => {
    const run = readStudioAgentRunSource()
    assert.match(run, /shouldIgnoreStudioSend\(plan\)/)
    assert.doesNotMatch(run, /plan\.kind === 'empty' \|\| busy/)
    assert.match(run, /busyAction === 'live-answer' \|\| plan\.kind === 'ask'/)
    const sendAt = run.indexOf('const send = async')
    const askAt = run.indexOf("plan.kind === 'ask'", sendAt)
    const redirectAt = run.indexOf("busyAction === 'stop' || busyAction === 'redirect'", sendAt)
    assert.ok(askAt > sendAt)
    assert.ok(redirectAt > askAt)
    assert.match(run, /busyAction === 'stop' \|\| busyAction === 'redirect'/)
    const sendFn = run.slice(sendAt, run.indexOf('peekShareAutoSubmit', sendAt))
    assert.match(sendFn, /shouldBeginCreateMakingOnSend/)
    assert.match(sendFn, /beginCreateMakingOnApp/)
    assert.match(sendFn, /shouldOpenNextCreatePlanEditionOnModifySend/)
    assert.match(sendFn, /openNextSealedCreatePlanOnApp/)
    assert.match(run, /keepCreateExecuteOnApp/)
    assert.doesNotMatch(sendFn, /applyCreatePrefAnswer/)
    assert.doesNotMatch(sendFn, /createPrefsSessionRef/)
    assert.doesNotMatch(sendFn, /shouldEnqueueCreateComposerNote/)
    assert.doesNotMatch(sendFn, /plan\.kind === 'continue'/)
    assert.doesNotMatch(run, /continueIntent: isContinueIntent/)
    assert.match(run, /historyForStudioRun\(/)
    assert.doesNotMatch(run, /wrapContinueAgentPrompt/)
    assert.match(run, /skipGuide: gates\.skipGuide/)
    assert.match(run, /locale: getLocale\(\) === 'en' \? 'en' : 'zh-CN'/)
  })
})
