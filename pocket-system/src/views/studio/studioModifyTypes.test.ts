import { readStudioAgentRunSource, readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  activeAskMessageId,
  createSheetAskPlacement,
  hasVisibleLiveAsk,
  latestHudAsk,
  planBusyComposerAction,
  resolveBusyBargeAction,
  resolveSessionHudAsk,
  isPreviewFeedbackAsk,
  shouldEnqueueLivePlanAnswer,
  STUDIO_REDIRECT_AGENT_PREFIX,
  studioAskChipsDisabled,
  studioAskShowsReport,
} from './studioModifyTypes.ts'
import type { PocketApp } from '../../types'

function app(partial: Partial<PocketApp>): PocketApp {
  return {
    id: 'a1',
    name: 'n',
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  }
}

describe('latestHudAsk', () => {
  it('prefers pendingAsk when present', () => {
    const got = latestHudAsk(
      app({
        pendingAsk: { question: 'from-pending', options: ['A'], askedAt: 1 },
        messages: [
          {
            id: 'm1',
            role: 'assistant',
            content: 'from-bubble',
            createdAt: 1,
            kind: 'ask',
            askOptions: ['B'],
          },
        ],
      }),
    )
    assert.deepEqual(got, { question: 'from-pending', options: ['A'] })
  })

  it('forwards acceptLabel from a pending feedback ask', () => {
    const got = latestHudAsk(
      app({
        pendingAsk: {
          question: '先试试这个应用',
          purpose: 'feedback',
          acceptLabel: '就这样',
          askedAt: 1,
        },
      }),
    )
    assert.equal(got?.acceptLabel, '就这样')
    assert.equal(got?.purpose, 'feedback')
  })

  it('forwards layoutAsk so home pin stays off the first layout confirm', () => {
    const got = latestHudAsk(
      app({
        pendingAsk: {
          question: '版面可以吗？',
          purpose: 'feedback',
          layoutAsk: true,
          askedAt: 1,
        },
      }),
    )
    assert.equal(got?.layoutAsk, true)
    assert.equal(got?.purpose, 'feedback')
  })

  it('falls back to the latest ask bubble', () => {
    const got = latestHudAsk(
      app({
        messages: [
          {
            id: 'm1',
            role: 'assistant',
            content: 'older',
            createdAt: 1,
            kind: 'ask',
            askOptions: ['A'],
          },
          {
            id: 'm2',
            role: 'assistant',
            content: 'newer',
            createdAt: 2,
            kind: 'ask',
            askOptions: ['B'],
          },
        ],
      }),
    )
    assert.deepEqual(got, { question: 'newer', options: ['B'] })
  })

  it('returns null when there is no ask', () => {
    assert.equal(latestHudAsk(app({})), null)
  })

  it('uses liveAsk when there is no pendingAsk', () => {
    const got = latestHudAsk(
      app({
        liveAsk: {
          question: '用浅色还是深色？',
          options: ['浅色', '深色'],
          purpose: 'plan',
        },
      }),
    )
    assert.deepEqual(got, {
      question: '用浅色还是深色？',
      options: ['浅色', '深色'],
      purpose: 'plan',
    })
  })
})

describe('activeAskMessageId', () => {
  it('returns the latest ask id only while awaiting', () => {
    const messages = [
      { id: 'a1', kind: 'ask' as const },
      { id: 'c1', kind: 'chat' as const },
      { id: 'a2', kind: 'ask' as const },
    ]
    assert.equal(activeAskMessageId(messages, true), 'a2')
    assert.equal(activeAskMessageId(messages, false), null)
    assert.equal(activeAskMessageId(messages, false, true), 'a2')
    assert.equal(activeAskMessageId([{ id: 'c1', kind: 'chat' }], true), null)
  })
})

describe('live plan HUD', () => {
  it('shows hook liveAsk while busy even if persist wiped app.liveAsk', () => {
    const got = resolveSessionHudAsk({
      liveAsk: {
        question: '列表疏一点还是密一点？',
        options: ['疏一点', '密一点'],
      },
      awaitingUser: false,
      app: app({
        liveAsk: null,
        messages: [
          {
            id: 'old',
            role: 'assistant',
            content: '上一轮的计划问',
            createdAt: 1,
            kind: 'ask',
          },
        ],
      }),
    })
    assert.deepEqual(got, {
      question: '列表疏一点还是密一点？',
      options: ['疏一点', '密一点'],
      purpose: 'plan',
    })
  })

  it('does not fall back to a stale app.liveAsk after the hook cleared', () => {
    const got = resolveSessionHudAsk({
      liveAsk: null,
      awaitingUser: false,
      app: app({
        liveAsk: {
          question: '已经答过了',
          options: ['A', 'B'],
          purpose: 'plan',
        },
      }),
    })
    assert.equal(got, null)
  })

  it('keeps preview-complete feedback chips off the speech bubble', () => {
    assert.equal(isPreviewFeedbackAsk('feedback'), true)
    assert.equal(isPreviewFeedbackAsk('choice'), false)
    assert.equal(isPreviewFeedbackAsk('plan'), false)
    assert.equal(isPreviewFeedbackAsk(undefined), false)
    const view = readStudioViewSource()
    const run = readStudioAgentRunSource()
    const transcript = readFileSync(
      fileURLToPath(new URL('./StudioImTranscript.tsx', import.meta.url)),
      'utf8',
    )
    assert.doesNotMatch(view, /StudioFeedbackBar/)
    assert.match(transcript, /StudioMessageActionRow/)
    assert.match(run, /presentFirstSuccessModifyTip\(/)
    assert.doesNotMatch(run, /promptPurpose: 'tip'/)
    assert.match(run, /firstSuccessNextStepPromptFields/)
    assert.match(run, /shouldOfferFeatureDoneHomeActions/)
    assert.doesNotMatch(run, /shouldOfferFirstSuccessPinTip/)
    assert.match(view, /studio-preview-host/)
    assert.match(view, /canStartStudioCapture/)
    assert.match(view, /studioAgentPreviewCapture/)
    // The body, the capture overlay and the dialog tail (which hosts the pack modal)
    // are rendered by the stage segment in that order.
    const stage = readFileSync(
      fileURLToPath(new URL('./view/StudioViewStage.tsx', import.meta.url)),
      'utf8',
    )
    const dialogTail = readFileSync(
      fileURLToPath(new URL('./view/StudioDialogTail.tsx', import.meta.url)),
      'utf8',
    )
    const bodyStart = stage.indexOf('className={`studio-body')
    const overlayAt = stage.indexOf('<StudioCaptureAnnotate')
    const tailAt = stage.indexOf('<StudioDialogTail')
    assert.ok(bodyStart > 0 && overlayAt > bodyStart && overlayAt < tailAt)
    assert.match(dialogTail, /<PackLightAppApkModal/)
    assert.equal(stage.slice(bodyStart, overlayAt).includes('StudioCaptureAnnotate'), false)
    const css = readStudioCss()
    const overlayCss = css.match(/\.studio-capture-overlay \{[^}]+\}/)
    assert.ok(overlayCss)
    assert.match(overlayCss[0], /z-index:\s*90/)
    assert.match(overlayCss[0], /pointer-events:\s*auto/)
    const footCss = css.match(/\.studio-create-sheet-foot \{[^}]+\}/)
    assert.ok(footCss)
    assert.match(footCss[0], /z-index:\s*7/)
    assert.doesNotMatch(css, /\.studio-feedback-bar\s*\{/)
    assert.match(css, /\.bubble-prompt/)
    const row = readFileSync(
      fileURLToPath(new URL('./StudioMessageActionRow.tsx', import.meta.url)),
      'utf8',
    )
    assert.match(row, /isPreviewFeedbackAsk\(message\.askPurpose\)/)
    assert.match(view, /createSheetAskPlacement/)
    assert.match(view, /askPlacement === 'foot'/)
    assert.match(view, /askPlacement === 'body'/)
  })

  it('shows report on working-app feedback, not on choice', () => {
    const report = () => undefined
    assert.equal(studioAskShowsReport({ purpose: 'feedback' }, report), true)
    assert.equal(studioAskShowsReport({ purpose: 'choice' }, report), false)
    const hud = readFileSync(new URL('./StudioAskHud.tsx', import.meta.url), 'utf8')
    assert.match(hud, /studioAskShowsReport\(ask, onReport\)/)
  })

  it('keeps plan chips enabled while busy', () => {
    assert.equal(studioAskChipsDisabled(true, 'plan'), false)
    assert.equal(studioAskChipsDisabled(true, 'choice'), true)
    assert.equal(studioAskChipsDisabled(true, 'feedback'), true)
    assert.equal(studioAskChipsDisabled(false, 'choice'), false)
    assert.equal(
      studioAskChipsDisabled(true, 'plan', !false && 'plan' !== 'plan'),
      false,
    )
    const hud = readFileSync(new URL('./StudioAskHud.tsx', import.meta.url), 'utf8')
    assert.match(hud, /studioAskChipsDisabled\(busy, ask\.purpose, disabled/)
  })

  it('queues a live plan answer only while busy', () => {
    assert.equal(
      shouldEnqueueLivePlanAnswer(true, { question: '用浅色还是深色？' }),
      true,
    )
    assert.equal(
      shouldEnqueueLivePlanAnswer(false, { question: '用浅色还是深色？' }),
      false,
    )
    assert.equal(shouldEnqueueLivePlanAnswer(true, null), false)
  })

  it('new runAgent clears leftover queued live answers before withUser', () => {
    const src = readStudioAgentRunSource()
    const start = src.indexOf('const capturedBase = stampCreatePrompt')
    const clearAt = src.indexOf('liveAnswersRef.current = []', start)
    const withUserAt = src.indexOf('const withUser: PocketApp', start)
    assert.ok(start > 0)
    assert.ok(clearAt > start)
    assert.ok(withUserAt > clearAt)
  })

  it('treats hook hudAsk purpose=plan as a visible live ask', () => {
    assert.equal(hasVisibleLiveAsk(null, null), false)
    assert.equal(
      hasVisibleLiveAsk(null, {
        purpose: 'plan',
        question: '列表疏一点还是密一点？',
      }),
      true,
    )
    assert.equal(
      hasVisibleLiveAsk(
        { question: '用浅色还是深色？' },
        { purpose: 'choice', question: '要不要改？' },
      ),
      true,
    )
  })
})

describe('composer busy actions', () => {
  it('plans stop, redirect, and live-answer from busy + draft + liveAsk', () => {
    assert.equal(
      planBusyComposerAction({ busy: true, draft: '', hasLiveAsk: false }),
      'stop',
    )
    assert.equal(
      planBusyComposerAction({
        busy: true,
        draft: '改成记待办',
        hasLiveAsk: false,
      }),
      'redirect',
    )
    assert.equal(
      planBusyComposerAction({
        busy: true,
        draft: '改成记待办',
        hasLiveAsk: false,
        bargeEnabled: false,
      }),
      'redirect',
    )
    assert.equal(
      planBusyComposerAction({
        busy: true,
        draft: '改成记待办',
        hasLiveAsk: false,
        bargeEnabled: true,
      }),
      'classify',
    )
    assert.equal(
      planBusyComposerAction({
        busy: true,
        draft: '再加一行说明',
        hasLiveAsk: false,
        bargeKind: 'supplement',
      }),
      'supplement',
    )
    assert.equal(
      planBusyComposerAction({
        busy: true,
        draft: '改成记待办',
        hasLiveAsk: false,
        bargeKind: 'redirect',
      }),
      'redirect',
    )
    assert.equal(
      planBusyComposerAction({
        busy: true,
        draft: '另做一版',
        hasLiveAsk: false,
        bargeKind: 'hard_fork',
      }),
      'hard_fork',
    )
    assert.deepEqual(resolveBusyBargeAction('supplement'), {
      abort: false,
      injectLive: true,
      pendingAsk: false,
    })
    assert.deepEqual(resolveBusyBargeAction('redirect'), {
      abort: true,
      injectLive: false,
      pendingAsk: false,
    })
    assert.deepEqual(resolveBusyBargeAction('hard_fork'), {
      abort: true,
      injectLive: false,
      pendingAsk: true,
    })
    assert.equal(
      planBusyComposerAction({
        busy: true,
        draft: '浅色',
        hasLiveAsk: true,
      }),
      'live-answer',
    )
    assert.equal(
      planBusyComposerAction({
        busy: true,
        draft: '浅色',
        hasLiveAsk: true,
        bargeEnabled: false,
      }),
      'live-answer',
    )
    assert.equal(
      planBusyComposerAction({
        busy: false,
        draft: '改成记待办',
        hasLiveAsk: false,
      }),
      'send',
    )
  })

  it('empty draft still Stop; with draft it is Send; liveAsk does not redirect', () => {
    const src = readFileSync(
      fileURLToPath(new URL('../../components/StudioComposer.tsx', import.meta.url)),
      'utf8',
    )
    assert.match(src, /planBusyComposerAction/)
    assert.match(src, /showStopControl/)
    assert.match(src, /busyAction === 'stop'/)
    assert.match(src, /onClick=\{onStop\}/)
    assert.match(src, /onClick=\{onSend\}/)
    assert.match(src, /compact=\{compact\}/)
    const plusAt = src.indexOf('studio-composer-plus')
    assert.ok(plusAt > 0)
    assert.match(src.slice(plusAt, plusAt + 400), /disabled=\{busy\}/)
  })

  it('redirect aborts then reruns without pendingContinue', () => {
    const run = readStudioAgentRunSource()
    assert.match(run, /pendingRedirectRef/)
    assert.match(run, /pendingContinue: redirecting \? null : interruptedContinue/)
    assert.match(run, /queueMicrotask/)
    assert.match(run, /studioRedirectAgentPrefix/)
    assert.match(run, /agentUserPrompt: `\$\{studioRedirectAgentPrefix\(/)
    assert.match(run, /classifyBusyBarge/)
    assert.match(run, /readAbsorbFlagsForPack\(/)
    assert.match(run, /if \(busyAction === 'classify'\)/)
    assert.match(run, /busyAction === 'supplement'/)
    assert.match(run, /injectStudioAgentLive/)
    const classifyAt = run.indexOf("if (busyAction === 'classify')")
    assert.ok(classifyAt > 0)
    assert.match(run.slice(classifyAt, classifyAt + 280), /classifyBusyBarge/)
    const supplementAt = run.indexOf("busyAction === 'supplement'")
    const supplementEnd = run.indexOf("if (busyAction === 'hard_fork')", supplementAt)
    assert.ok(supplementAt > 0)
    assert.ok(supplementEnd > supplementAt)
    assert.doesNotMatch(run.slice(supplementAt, supplementEnd), /abortRef\.current\?\.abort/)
    assert.match(run.slice(supplementAt, supplementEnd), /persistStudioUserChatTurn/)
    const forkAt = run.indexOf("busyAction === 'hard_fork'")
    const forkEnd = run.indexOf("if (busyAction === 'stop' || busyAction === 'redirect')", forkAt)
    assert.match(run.slice(forkAt, forkEnd), /persistStudioUserChatTurn/)
    const redirectAt = run.indexOf("busyAction === 'stop' || busyAction === 'redirect'")
    const redirectEnd = run.indexOf('const { text, display, attachGuide', redirectAt)
    assert.match(run.slice(redirectAt, redirectEnd), /persistStudioUserChatTurn/)
    assert.doesNotMatch(run, /分类档位|并行模式/)
    assert.equal(
      STUDIO_REDIRECT_AGENT_PREFIX,
      '用户改口，按这个继续，不要当全新需求',
    )
    assert.doesNotMatch(run, /setDraft\(STUDIO_REDIRECT_AGENT_PREFIX/)
  })
})

describe('createSheetAskPlacement', () => {
  it('puts live asks in the foot when preview covers the list', () => {
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: true,
        prefsAsk: false,
        purpose: 'feedback',
        hasTranscriptAskId: true,
      }),
      'foot',
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: true,
        prefsAsk: true,
        purpose: 'choice',
        hasTranscriptAskId: false,
      }),
      'foot',
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: true,
        prefsAsk: false,
        purpose: 'choice',
        hasTranscriptAskId: true,
      }),
      'foot',
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: true,
        prefsAsk: false,
        purpose: 'plan',
        hasTranscriptAskId: true,
      }),
      'foot',
    )
  })

  it('keeps feedback and prefs in the body when preview is off', () => {
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: false,
        prefsAsk: false,
        purpose: 'feedback',
        hasTranscriptAskId: true,
      }),
      'body',
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: false,
        prefsAsk: true,
        purpose: 'choice',
        hasTranscriptAskId: false,
      }),
      'body',
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: false,
        prefsAsk: false,
        purpose: 'choice',
        hasTranscriptAskId: true,
      }),
      'body',
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: false,
        prefsAsk: false,
        purpose: 'plan',
        hasTranscriptAskId: true,
      }),
      null,
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: false,
        prefsAsk: false,
        purpose: 'plan',
        hasTranscriptAskId: false,
      }),
      'foot',
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: false,
        prefsAsk: false,
        hasTranscriptAskId: false,
      }),
      null,
    )
    assert.equal(
      createSheetAskPlacement({
        previewCoversList: false,
        prefsAsk: false,
        purpose: 'feedback',
        hasTranscriptAskId: true,
        planFloor: true,
      }),
      'foot',
    )
  })

  it('does not leave preview feedback only on the covered body panel', () => {
    const view = readStudioViewSource()
    assert.match(view, /createSheetAskPlacement/)
    assert.match(
      view,
      /askPanel=\{\s*askPlacement === 'body' && footConfirmSurface\.kind !== 'llm-ask'/,
    )
    assert.match(view, /askPlacement === 'foot' &&/)
    assert.doesNotMatch(
      view,
      /askPanel=\{\s*hudAsk &&\s*\(createPrefsAsk \|\| hudAsk\.purpose === 'feedback'\)/,
    )
    assert.match(view, /latestOpenPrompt/)
    assert.match(view, /StudioMessageActionRow/)
    assert.match(view, /footHostedPromptId=\{createOpenPrompt\?\.id \?\? null\}/)
    const transcript = readFileSync(
      fileURLToPath(new URL('./StudioImTranscript.tsx', import.meta.url)),
      'utf8',
    )
    assert.match(
      transcript,
      /m\.kind === 'prompt' && m\.id === footHostedPromptId/,
    )
    const css = readStudioCss()
    assert.match(
      css,
      /\.studio\.is-create-preview-framed \.studio-create-sheet \{\s*z-index:\s*auto;/,
    )
    assert.match(
      css,
      /\.studio\.is-create-preview-full \.studio-create-sheet \{[^}]*visibility:\s*hidden/,
    )
    assert.match(css, /\.studio-create-sheet-foot \{[\s\S]*?z-index:\s*7;/)
    assert.match(css, /\.studio-create-sheet-foot \.studio-ask-hud/)
  })

  it('resets plan/preview singletons when the app id changes', () => {
    const view = readStudioViewSource()
    assert.match(view, /resetCreateLookOnAppChange\(\)/)
    assert.match(view, /resetCreatePreviewModeOnAppChange\(\)/)
    assert.match(view, /resetCreateLookOnAppChange\(\{ notify: true \}\)/)
    assert.match(view, /resetCreatePreviewModeOnAppChange\(\{ notify: true \}\)/)
    assert.match(
      view,
      /if \(createDraftAppIdRef\.current !== app\.id\) \{[\s\S]*resetCreateLookOnAppChange\(\)[\s\S]*resetCreatePreviewModeOnAppChange\(\)/,
    )
  })
})
