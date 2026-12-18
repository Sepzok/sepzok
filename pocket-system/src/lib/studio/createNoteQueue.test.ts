import { readStudioAgentRunSource, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  enqueueCreateNote,
  formatCreateNotesFollowUp,
  shouldEnqueueCreateComposerNote,
  shouldFlushCreateNotesAfterRun,
  shouldHoldCreateNoteFlush,
  shouldWrapCreateFillIterateAgentPrompt,
  takeCreateNotesFollowUp,
  wrapCreateFillIterateAgentPrompt,
} from './createNoteQueue.ts'
import { planBusyComposerAction } from '../../views/studio/studioModifyTypes.ts'

describe('createNoteQueue', () => {
  it('wraps post-first-version composer edits for the agent only', () => {
    assert.match(
      wrapCreateFillIterateAgentPrompt('合计大一点', 'zh-CN'),
      /请据此继续修改应用/,
    )
    assert.match(
      wrapCreateFillIterateAgentPrompt('合计大一点', 'zh-CN'),
      /合计大一点$/,
    )
    assert.equal(
      shouldWrapCreateFillIterateAgentPrompt({
        agentUserPrompt: '合计大一点',
        createPlanConfirmed: true,
        hasShippedFiles: true,
        attachGuide: false,
      }),
      true,
    )
    assert.equal(
      shouldWrapCreateFillIterateAgentPrompt({
        agentUserPrompt: '按这份计划开始做',
        createPlanConfirmed: true,
        hasShippedFiles: true,
        attachGuide: false,
      }),
      false,
    )
  })

  it('formats a follow-up from queued notes', () => {
    const notes = enqueueCreateNote([], '先不要「合计」')
    const follow = formatCreateNotesFollowUp(notes)
    assert.match(follow || '', /请按这些意见改/)
    assert.match(follow || '', /先不要「合计」/)
  })

  it('does not enqueue empty text', () => {
    assert.deepEqual(enqueueCreateNote([], '   '), [])
  })

  it('takeCreateNotesFollowUp clears the queue', () => {
    const notes = enqueueCreateNote([], '标题大一点')
    const { followUp, remaining } = takeCreateNotesFollowUp(notes)
    assert.match(followUp || '', /标题大一点/)
    assert.equal(remaining.length, 0)
  })

  it('never queues composer notes; busy typed text uses redirect', () => {
    assert.equal(
      shouldEnqueueCreateComposerNote({
        busy: true,
        emptyCreate: true,
        draft: '标题大一点',
        hasLiveAsk: false,
      }),
      false,
    )
    assert.equal(
      shouldEnqueueCreateComposerNote({
        busy: true,
        emptyCreate: false,
        draft: '标题大一点',
        hasLiveAsk: false,
      }),
      false,
    )
    assert.equal(
      shouldEnqueueCreateComposerNote({
        busy: true,
        emptyCreate: true,
        draft: '标题大一点',
        hasLiveAsk: true,
      }),
      false,
    )
    assert.equal(
      shouldEnqueueCreateComposerNote({
        busy: false,
        emptyCreate: true,
        draft: '标题大一点',
        hasLiveAsk: false,
      }),
      false,
    )
  })

  it('busy typed text uses the shared redirect, not a create note', () => {
    const action = planBusyComposerAction({
      busy: true,
      draft: '先不要「合计」',
      hasLiveAsk: false,
    })
    assert.equal(action, 'redirect')
    assert.equal(
      shouldEnqueueCreateComposerNote({
        busy: true,
        emptyCreate: true,
        draft: '先不要「合计」',
        hasLiveAsk: false,
      }),
      false,
    )
  })

  it('plan editor writes locally and never enqueues drop/focus notes', () => {
    const view = readStudioViewSource()
    const panel = readFileSync(
      new URL('../../views/studio/CreatePlanPanel.tsx', import.meta.url),
      'utf8',
    )
    const run = readStudioAgentRunSource()
    assert.match(view, /persistCreatePlan/)
    assert.doesNotMatch(view, /flushDirtyCreatePlanToTranscript/)
    assert.doesNotMatch(view, /onDraftChange=\{onCreatePlanDraftChange\}/)
    assert.match(view, /onQuote=/)
    assert.match(panel, /onQuote/)
    assert.match(panel, /planContentEqual\(current, plan\)/)
    assert.match(panel, /shouldFlushCreatePlanDraft\(current, plan\)/)
    assert.match(panel, /useLayoutEffect\(\(\) => \{[\s\S]*?shouldFlushCreatePlanDraft/)
    assert.doesNotMatch(
      view,
      /if \(current\.messages\.some\(isCreatePlanMessage\)\) return/,
    )
    assert.match(view, /onChange=\{\(update\) => \{/)
    assert.match(view, /requireSessionActions\(pluginHost\)\.confirmPlan/)
    assert.doesNotMatch(view, /createPlanItemPrompt/)
    assert.doesNotMatch(view, /enqueueCreateNote\(createPlanItemPrompt/)
    assert.match(panel, /addCreatePlanItem/)
    assert.match(panel, /removeCreatePlanItem/)
    assert.match(panel, /setCreatePlanItemLabel/)
    assert.doesNotMatch(panel, /onDrop|onFocus|enqueueCreateNote/)
    const enqueueStart = run.indexOf('const enqueueCreateNote = useCallback')
    const enqueueEnd = run.indexOf('}, [])', enqueueStart)
    const enqueue = run.slice(enqueueStart, enqueueEnd)
    assert.match(enqueue, /shouldHoldCreateNoteFlush/)
    assert.doesNotMatch(enqueue, /abortRef\.current\?\.abort/)
    assert.match(run, /shouldFlushCreateNotesAfterRun/)
    const autoSubmitStart = run.indexOf('const text = peekShareAutoSubmit(app.id)')
    const autoSubmitBlock = run.slice(
      Math.max(0, autoSubmitStart - 160),
      autoSubmitStart + 360,
    )
    assert.doesNotMatch(autoSubmitBlock, /isCreatePlanConfirmed/)
    assert.match(autoSubmitBlock, /consumeShareAutoSubmit\(app\.id\)/)
    assert.match(run, /wrapCreateFillIterateAgentPrompt/)
    assert.match(run, /shouldWrapCreateFillIterateAgentPrompt/)
    assert.match(run, /peekShareAutoSubmit/)
    assert.match(run, /clearShareAutoSubmit/)
    assert.match(run, /skipUserMessage: true/)
    assert.match(run, /pendingContinueMakingRef/)
    assert.match(run, /shouldFlushQueuedCreatePlanMake/)
    assert.match(run, /shouldSendCreatePlanMakeFollowUp/)
    // Write-first → usable plan: seal host-make before layout follow-up so the
    // native empty-app write gate sees executing + usable.
    assert.match(run, /applyHostMakeOnApp\(withPlan\)/)
    assert.match(run, /applyHostMakeOnApp\(planBase\)/)
    assert.match(run, /applyHostDismissOnApp/)
    assert.match(run, /emitHostContinue\(/)
    assert.match(run, /adoptIdea: true/)
    assert.match(run, /hostAction === 'studio.ask.dismiss'/)
    assert.match(run, /hostAction === 'studio.turn.finish'/)
    const session = readFileSync(
      new URL('../../light-app/createSession.ts', import.meta.url),
      'utf8',
    )
    const confirmStart = session.indexOf('export function confirmCreatePlan')
    const confirmEnd = session.indexOf('export function confirmHostMake', confirmStart)
    const confirm = session.slice(confirmStart, confirmEnd)
    assert.match(confirm, /applyCreatePlanSubmitOnApp/)
    assert.match(confirm, /shouldResendCreatePlanMake/)
    assert.match(confirm, /if \(already && !pending && !needFollow && !retryMake\) return true/)
    assert.match(confirm, /shouldSendCreatePlanMakeFollowUp/)
    assert.match(confirm, /skipUserMessage: true/)
    assert.match(confirm, /formatCreatePlanConfirmTranscript/)
    assert.doesNotMatch(confirm, /content: prompt/)
    assert.match(confirm, /asModify: already/)
    assert.match(confirm, /applyHostMakeOnApp/)
    assert.match(confirm, /applyHostAdoptOnApp/)
    assert.match(confirm, /shouldHostMakeCreatePlan/)
    assert.match(confirm, /opts\?\.hostMake === true/)
    assert.match(confirm, /skipConfirmTranscript/)
    assert.match(confirm, /adoptIdea: Boolean\(opts\?\.adoptIdea\)/)
    assert.doesNotMatch(confirm, /seedOrRefreshUnconfirmedPlanFromIdea/)
    assert.match(confirm, /formatUseIdeaAgentText/)
    assert.match(confirm, /formatCreatePlanWriteFirstPrompt/)
    assert.match(confirm, /else if \(hostMake\)/)
    assert.match(confirm, /pendingCreatePlanSubmitRef/)
    assert.match(confirm, /isCreateStartMakeAsk/)
    assert.match(confirm, /isCreatePlanChatConfirmAsk/)
    assert.doesNotMatch(confirm, /abortRef\.current\?\.abort/)
    assert.match(confirm, /isCompletedIdeaCard/)
    assert.match(confirm, /ideaTitleFromCard\(ideaContent\)/)
    assert.doesNotMatch(confirm, /planAdoptIdeaPersist\(/)
  })

  it('does not flush notes while a hard-fork ask is still open', () => {
    assert.equal(
      shouldFlushCreateNotesAfterRun({
        hasQueuedRedirect: false,
        pausedForAsk: true,
      }),
      false,
    )
    assert.equal(
      shouldFlushCreateNotesAfterRun({
        hasQueuedRedirect: false,
        pausedForAsk: false,
      }),
      true,
    )
    assert.equal(
      shouldFlushCreateNotesAfterRun({
        hasQueuedRedirect: true,
        pausedForAsk: false,
      }),
      false,
    )
    assert.equal(
      shouldFlushCreateNotesAfterRun({
        hasQueuedRedirect: false,
        pausedForAsk: false,
        userStopped: true,
      }),
      false,
    )
    assert.equal(
      shouldHoldCreateNoteFlush({ busy: false, awaitingUser: true }),
      true,
    )
    assert.equal(
      shouldHoldCreateNoteFlush({ busy: true, awaitingUser: false }),
      true,
    )
    assert.equal(
      shouldHoldCreateNoteFlush({ busy: false, awaitingUser: false }),
      false,
    )
  })
})
