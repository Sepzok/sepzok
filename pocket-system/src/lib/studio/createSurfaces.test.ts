import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  coerceCreateDrawer,
  coerceCreatePage,
  createDrawerShowsComposer,
  createPageShowsComposer,
  createProcessDrawerEnabled,
  createProcessPageEnabled,
  createProcessShowsOnStage,
  createStageShowsInvite,
  createStageShowsIterateScope,
  createStageShowsWork,
  DEFAULT_CREATE_DRAWER,
  DEFAULT_CREATE_OCCUPANCY,
  DEFAULT_CREATE_PAGE,
  createPageForOpen,
  defaultCreatePage,
  isCreatePreviewUsable,
  planWorkStatus,
  resolveCreateStageOccupancy,
  shouldAutoOpenCreatePreviewOnOccupancyChange,
  shouldBounceDismissedIdeaPage,
  shouldOpenCreateProcessOnIdea,
  shouldLeavePlanPage,
  shouldRevealCreatePreviewSurface,
  shouldShowCreateIdeaStep,
} from './createSurfaces.ts'

describe('createSurfaces', () => {
  it('does not let a closed idea dialog block plan or preview', () => {
    assert.equal(
      shouldBounceDismissedIdeaPage({
        page: 'idea',
        ideaDismissed: true,
        companionOpen: false,
      }),
      true,
    )
    assert.equal(
      shouldBounceDismissedIdeaPage({
        page: 'plan',
        ideaDismissed: true,
        companionOpen: false,
      }),
      false,
    )
    assert.equal(
      shouldBounceDismissedIdeaPage({
        page: 'preview',
        ideaDismissed: true,
        companionOpen: false,
      }),
      false,
    )
    const activate = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../light-app/activate.tsx'),
      'utf8',
    )
    assert.match(activate, /shouldBounceDismissedIdeaPage\(/)
  })

  it('keeps four peer pages keyed off occupancy defaults', () => {
    assert.equal(DEFAULT_CREATE_PAGE, 'process')
    assert.equal(createPageForOpen({ messages: [] }), 'process')
    assert.equal(
      createPageForOpen({
        messages: [],
        conversation: { preview: '午饭面' },
      }),
      'process',
    )
    assert.equal(
      createPageForOpen({
        messages: [{ content: '做好了' }],
      }),
      'process',
    )
    assert.equal(DEFAULT_CREATE_OCCUPANCY, 'process')
    assert.equal(DEFAULT_CREATE_DRAWER, 'none')
    assert.equal(coerceCreatePage('plan'), 'plan')
    assert.equal(coerceCreatePage('process'), 'process')
    assert.equal(coerceCreatePage('idea'), 'idea')
    assert.equal(coerceCreatePage('preview'), 'preview')
    assert.equal(coerceCreatePage('history'), 'history')
    // History is browse only: the composer stays closed until opened.
    assert.equal(createPageShowsComposer({ page: 'history', opened: false }), false)
    assert.equal(coerceCreatePage('chat'), 'process')
    assert.equal(coerceCreateDrawer('plan'), 'plan')
    assert.equal(coerceCreateDrawer('preview'), 'none')
    assert.equal(createPageShowsComposer({ page: 'preview', opened: false }), false)
    assert.equal(createPageShowsComposer({ page: 'preview', opened: true }), true)
    assert.equal(createPageShowsComposer({ page: 'idea', opened: false }), true)
    assert.equal(createPageShowsComposer({ page: 'idea', opened: true }), true)
    assert.equal(createPageShowsComposer({ page: 'plan', opened: false }), false)
    assert.equal(createPageShowsComposer({ page: 'process', opened: false }), true)
    assert.equal(createDrawerShowsComposer('none'), false)
    assert.equal(createDrawerShowsComposer('plan'), true)
    assert.equal(defaultCreatePage('process'), 'process')
    assert.equal(defaultCreatePage('preview'), 'preview')
    assert.equal(createStageShowsWork('process'), false)
    assert.equal(createStageShowsWork('preview'), true)
    assert.equal(
      createStageShowsIterateScope({ hasPlan: false, making: false }),
      false,
    )
    assert.equal(
      createStageShowsIterateScope({ hasPlan: true, making: false }),
      true,
    )
    assert.equal(
      shouldShowCreateIdeaStep({
        iterateScope: false,
        ideaSurfaceActive: false,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateIdeaStep({
        iterateScope: true,
        ideaSurfaceActive: false,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateIdeaStep({
        iterateScope: true,
        ideaSurfaceActive: true,
      }),
      true,
    )
  })

  it('keeps process on the making stage and never pops a covering sheet for idea', () => {
    // making here means isCreateExecuting — idea transcript alone must stay false.
    assert.equal(
      createProcessShowsOnStage({ occupancy: 'process', making: true }),
      true,
    )
    assert.equal(
      createProcessShowsOnStage({ occupancy: 'process', making: false }),
      false,
    )
    assert.equal(
      createProcessShowsOnStage({ occupancy: 'preview', making: true }),
      false,
    )
    assert.equal(
      createStageShowsInvite({
        occupancy: 'process',
        busy: false,
        hasPlan: false,
        hasTranscript: true,
      }),
      false,
    )
    assert.equal(createProcessPageEnabled('process'), false)
    assert.equal(createProcessPageEnabled('preview'), true)
    assert.equal(createProcessDrawerEnabled('process'), false)
    assert.equal(createProcessDrawerEnabled('preview'), true)
    // Plan is never occupancy — page stays available on either stage.
    assert.equal(
      resolveCreateStageOccupancy({ previewUsable: false, hasPlan: true }),
      'process',
    )
    assert.equal(
      resolveCreateStageOccupancy({ previewUsable: true, hasPlan: true }),
      'preview',
    )
    assert.equal(
      shouldOpenCreateProcessOnIdea({
        ideaBusy: true,
        wasIdeaBusy: false,
        hasCompletedIdea: false,
      }),
      false,
    )
    assert.equal(
      shouldOpenCreateProcessOnIdea({
        ideaBusy: false,
        wasIdeaBusy: true,
        hasCompletedIdea: true,
      }),
      false,
    )
    assert.equal(
      shouldOpenCreateProcessOnIdea({
        ideaBusy: false,
        wasIdeaBusy: false,
        hasCompletedIdea: true,
      }),
      false,
    )
    assert.equal(
      shouldOpenCreateProcessOnIdea({
        ideaBusy: true,
        wasIdeaBusy: true,
        hasCompletedIdea: false,
      }),
      false,
    )
    assert.equal(
      shouldOpenCreateProcessOnIdea({
        ideaBusy: false,
        wasIdeaBusy: true,
        hasCompletedIdea: false,
      }),
      false,
    )
  })

  it('never jumps away when the first version lands', () => {
    assert.equal(
      shouldRevealCreatePreviewSurface({
        wasPreviewAvailable: false,
        previewAvailable: true,
        surface: 'chat',
      }),
      false,
    )
    assert.equal(
      shouldRevealCreatePreviewSurface({
        wasPreviewAvailable: false,
        previewAvailable: true,
      }),
      false,
    )
  })
})

describe('create stage occupancy', () => {
  it('keeps the making process on stage while the first make is still running', () => {
    assert.equal(
      isCreatePreviewUsable({
        previewReady: true,
        holdCreateCover: false,
        busy: true,
        latchedUsable: false,
      }),
      false,
    )
    assert.equal(
      isCreatePreviewUsable({
        previewReady: false,
        holdCreateCover: true,
        busy: true,
        latchedUsable: false,
      }),
      false,
    )
    assert.equal(
      resolveCreateStageOccupancy({ previewUsable: false, hasPlan: false }),
      'process',
    )
    assert.equal(
      resolveCreateStageOccupancy({ previewUsable: false, hasPlan: true }),
      'process',
    )
    assert.notEqual(
      String(resolveCreateStageOccupancy({ previewUsable: false, hasPlan: true })),
      'plan',
    )
    assert.equal(
      createStageShowsInvite({
        occupancy: 'process',
        busy: false,
        hasPlan: true,
      }),
      false,
    )
    assert.equal(
      createStageShowsInvite({
        occupancy: 'process',
        busy: true,
        hasPlan: false,
      }),
      false,
    )
    assert.equal(
      createStageShowsInvite({
        occupancy: 'process',
        busy: false,
        hasPlan: false,
        hasTranscript: true,
      }),
      false,
    )
    assert.equal(
      createStageShowsInvite({
        occupancy: 'process',
        busy: false,
        hasPlan: false,
        hasTranscript: false,
      }),
      true,
    )
  })

  it('keeps invite when only capability hints would pad the transcript', async () => {
    const { hasCreateConversationProgress, createImHint } = await import(
      './createImTurns.ts'
    )
    assert.equal(
      hasCreateConversationProgress([createImHint('先下载语音，就能说话')]),
      false,
    )
    assert.equal(
      createStageShowsInvite({
        occupancy: 'process',
        busy: false,
        hasPlan: false,
        hasTranscript: hasCreateConversationProgress([
          createImHint('先下载语音，就能说话'),
        ]),
      }),
      true,
    )
  })

  it('gives the stage to the product only after a usable first version', () => {
    assert.equal(
      isCreatePreviewUsable({
        previewReady: true,
        holdCreateCover: false,
        busy: false,
        latchedUsable: false,
      }),
      true,
    )
    assert.equal(
      resolveCreateStageOccupancy({ previewUsable: true, hasPlan: true }),
      'preview',
    )
    assert.equal(
      resolveCreateStageOccupancy({ previewUsable: true, hasPlan: false }),
      'preview',
    )
  })

  it('keeps the last usable version while a later turn runs', () => {
    assert.equal(
      isCreatePreviewUsable({
        previewReady: true,
        holdCreateCover: false,
        busy: true,
        latchedUsable: true,
      }),
      true,
    )
    assert.equal(
      isCreatePreviewUsable({
        previewReady: false,
        holdCreateCover: true,
        busy: true,
        latchedUsable: true,
      }),
      true,
    )
    assert.equal(
      createStageShowsWork(
        resolveCreateStageOccupancy({
          previewUsable: true,
          hasPlan: true,
        }),
      ),
      true,
    )
  })
})

describe('auto-opened plan page leave rule', () => {
  it('stays open for an unstarted auto-opened plan', () => {
    assert.equal(
      shouldLeavePlanPage({ page: 'plan', autoOpened: true, executing: false }),
      false,
    )
  })

  it('stays on plan while making until preview handoff', () => {
    assert.equal(
      shouldLeavePlanPage({ page: 'plan', autoOpened: true, executing: true }),
      false,
    )
  })

  it('never auto-closes a manually opened plan, even while making', () => {
    assert.equal(
      shouldLeavePlanPage({ page: 'plan', autoOpened: false, executing: true }),
      false,
    )
    assert.equal(
      shouldLeavePlanPage({ page: 'plan', autoOpened: false, executing: false }),
      false,
    )
  })

  it('only applies to the plan page', () => {
    assert.equal(
      shouldLeavePlanPage({ page: 'process', autoOpened: true, executing: true }),
      false,
    )
    assert.equal(
      shouldLeavePlanPage({ page: 'preview', autoOpened: true, executing: true }),
      false,
    )
  })

  it('simulates open → start → finish: plan sheet stays through making', () => {
    const samples = [false, false, true, true, false]
    let page: 'plan' | 'process' = 'plan'
    const autoOpened = true
    const seen: string[] = []
    for (const executing of samples) {
      if (shouldLeavePlanPage({ page, autoOpened, executing })) page = 'process'
      seen.push(page)
    }
    assert.deepEqual(seen, ['plan', 'plan', 'plan', 'plan', 'plan'])
  })
})

describe('initial create page for auto-submitted apps', () => {
  it('auto-submitted app opens on process even though the seed is not in the draft yet', () => {
    assert.equal(createPageForOpen({ messages: [] }, { autoSubmit: true }), 'process')
  })

  it('blank app that is not auto-submitted opens on process', () => {
    assert.equal(createPageForOpen({ messages: [] }, { autoSubmit: false }), 'process')
    assert.equal(createPageForOpen({ messages: [] }), 'process')
  })

  it('wiring: StudioView and the page state hook pass autoSubmit, not the draft', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readStudioViewSource()
    const nav = readFileSync(join(here, '../../views/studio/view/useStudioCreateNav.tsx'), 'utf8')
    assert.match(view, /createPageForOpen\(app, \{ autoSubmit: autoSubmit === true \}\)/)
    assert.match(nav, /createPageForOpen\(app, \{ autoSubmit: studioBag\.autoSubmit === true \}\)/)
    assert.doesNotMatch(view + nav, /hasRequest/)
  })

  it('an app with a transcript opens on process regardless of options', () => {
    assert.equal(
      createPageForOpen({ messages: [{ content: '做好了' }] }, { autoSubmit: false }),
      'process',
    )
  })
})

describe('plan page work status (a hand-opened plan must not look stuck)', () => {
  const base = { executing: true, agentBusy: false, occupancy: 'process' as const }

  it('says making while the agent runs, whatever the stage shows', () => {
    assert.equal(planWorkStatus({ ...base, agentBusy: true }), 'making')
    assert.equal(planWorkStatus({ ...base, agentBusy: true, occupancy: 'preview' }), 'making')
  })

  it('says done once the run ended with a usable app', () => {
    assert.equal(planWorkStatus({ ...base, occupancy: 'preview' }), 'done')
  })

  it('says nothing before start, or when the run stopped without a usable app', () => {
    assert.equal(planWorkStatus({ ...base, executing: false, agentBusy: true }), null)
    assert.equal(planWorkStatus({ ...base, executing: false, occupancy: 'preview' }), null)
    assert.equal(planWorkStatus(base), null)
  })

  it('wiring: the plan pin shows the status and the done state opens the app', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const pin = readFileSync(join(here, '../../views/studio/CreatePlanPin.tsx'), 'utf8')
    const floors = readFileSync(join(here, '../../views/studio/view/useStudioPlanFloors.tsx'), 'utf8')
    assert.match(pin, /data-testid="create-plan-work"/)
    assert.match(pin, /workStatus === 'done' && onViewApp/)
    assert.match(floors, /planWorkStatus\(\{/)
    assert.match(floors, /agentBusy: Boolean\(busy\)/)
    assert.match(floors, /onViewApp=\{\(\) => \{[\s\S]*openCreateRun\(\)/)
    assert.match(floors, /hasPreviewableCreateLayout\(app\.files\)/)
    assert.match(floors, /previewReady: previewLayoutReady/)
  })
})

describe('auto-open preview on occupancy change', () => {
  it('stays on conversation when opening an existing app or after list hydration without making', () => {
    assert.equal(
      shouldAutoOpenCreatePreviewOnOccupancyChange({
        prevOccupancy: 'process',
        occupancy: 'preview',
        sawBusyInSession: false,
      }),
      false,
    )
    assert.equal(
      shouldAutoOpenCreatePreviewOnOccupancyChange({
        prevOccupancy: 'preview',
        occupancy: 'preview',
        sawBusyInSession: false,
      }),
      false,
    )
  })

  it('auto-opens preview when first version lands after making ran in this session', () => {
    assert.equal(
      shouldAutoOpenCreatePreviewOnOccupancyChange({
        prevOccupancy: 'process',
        occupancy: 'preview',
        sawBusyInSession: true,
      }),
      true,
    )
    assert.equal(
      shouldAutoOpenCreatePreviewOnOccupancyChange({
        prevOccupancy: 'preview',
        occupancy: 'preview',
        sawBusyInSession: true,
      }),
      false,
    )
  })

  it('wiring: useStudioAskHandlers gates preview auto-open and syncCreateDraftOnAppIdChange resets the latch', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const ask = readFileSync(
      join(here, '../../views/studio/view/useStudioAskHandlers.ts'),
      'utf8',
    )
    const sync = readFileSync(
      join(here, '../../views/studio/view/syncCreateDraftOnAppIdChange.ts'),
      'utf8',
    )
    assert.match(ask, /shouldAutoOpenCreatePreviewOnOccupancyChange\(/)
    assert.match(ask, /if \(busy\) sawBusyForPreviewRef\.current = true/)
    assert.match(sync, /sawBusyForPreviewRef\.current = false/)
    assert.match(sync, /occupancyRef\.current = 'process'/)
  })
})
