import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import { readComponentsCss } from '../../scripts/lib/read-styles-source.mjs'
import { readStudioAgentRunSource, readStudioCss, readStudioViewSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  expandHudToChat,
  initialStudioPanelState,
  openAskHud,
  openChat,
  openSimpleHud,
  resolveStudioAutoSubmit,
  resolveStudioOpenChat,
  restoreFromModify,
  shouldShowCreateSheet,
  shouldShowEmptyCreatePicker,
  shrinkToHud,
  stowPanel,
  type StudioPanelState,
} from './studioPanel.ts'

describe('studioPanel', () => {
  it('starts stowed when empty so the create sheet can own first paint', () => {
    assert.deepEqual(initialStudioPanelState(false), {
      panel: 'stowed',
      restorePanel: 'chat',
    })
    assert.deepEqual(initialStudioPanelState(true), {
      panel: 'stowed',
      restorePanel: 'chat',
    })
  })

  it('intent new/draft/edit stay stowed so the create dialog owns first paint', () => {
    assert.deepEqual(initialStudioPanelState(false, { intent: 'new' }), {
      panel: 'stowed',
      restorePanel: 'chat',
    })
    assert.deepEqual(initialStudioPanelState(true, { intent: 'draft' }), {
      panel: 'stowed',
      restorePanel: 'chat',
    })
    assert.deepEqual(initialStudioPanelState(true, { intent: 'edit' }), {
      panel: 'stowed',
      restorePanel: 'chat',
    })
    assert.deepEqual(initialStudioPanelState(false, { intent: 'edit' }), {
      panel: 'stowed',
      restorePanel: 'chat',
    })
    assert.deepEqual(
      initialStudioPanelState(true, { simpleMode: true, intent: 'edit' }),
      { panel: 'stowed', restorePanel: 'hud' },
    )
  })

  it('create dialog owns the composer for new / draft / edit', () => {
    assert.equal(resolveStudioOpenChat('edit'), true)
    assert.equal(resolveStudioOpenChat('new'), true)
    assert.equal(resolveStudioOpenChat('edit', false), false)
  })

  it('create sheet keeps pref ask instead of resetting the picker', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readStudioViewSource()
    assert.match(view, /shouldShowCreateSheet\(\{[\s\S]*?createBriefActive/)
    assert.match(view, /Boolean\(createPrefsAsk\)/)
    assert.match(view, /askPanel=/)
    assert.match(view, /createSheetAskPlacement/)
    assert.match(view, /askPlacement === 'foot'/)
    const panel = readFileSync(
      join(here, '../views/studio/StudioModifyPanel.tsx'),
      'utf8',
    )
    assert.match(panel, /forceSheet/)
    assert.match(panel, /onLeaveStudio/)
    assert.match(panel, /showSheet &&\s*simpleMode &&/)
    assert.match(view, /StudioAskHud/)
    assert.doesNotMatch(view, /CreateGuideExamplePicker/)
    assert.doesNotMatch(view, /ChoiceReplyField/)
  })

  it('Studio edit mounts the create dialog, not a second composer', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readStudioViewSource()
    const launcher = readFileSync(
      join(here, '../app/useStudioLauncher.ts'),
      'utf8',
    )
    assert.match(view, /StudioImTranscript/)
    assert.doesNotMatch(view, /setCreateProcessOpen/)
    assert.doesNotMatch(view, /intent === 'edit'\) return/)
    assert.match(view, /shouldShowCreateLuckyLanding/)
    assert.match(view, /shouldShowCreateImActionBar\(/)
    assert.match(view, /shouldHideCreateIdeaBar\(/)
    assert.match(view, /hasWorkingPreview: hasWorkingCreatePreview/)
    assert.match(view, /previewCoversList/)
    assert.match(
      view,
      /if \(!previewCoversList\) return\s*setSelectedCreateMsgId\(null\)/,
    )
    assert.match(view, /!showCreateImBar \? null/)
    assert.match(view, /shouldCloseIdeaScopeAfterIdea\(/)
    assert.match(view, /wasIdeaBusy/)
    assert.match(view, /ideaBusyPrevRef/)
    assert.doesNotMatch(
      view,
      /if \(!hasIdeaCard \|\| !ideaScopeOpen \|\| ideaBusy\)/,
    )
    assert.match(launcher, /resolveStudioOpenChat\(/)
    assert.match(launcher, /hydrateListedApp\(/)
    assert.match(launcher, /pickStudioOpenApp\(/)
    const appRoot = readAppSource()
    const nav = readFileSync(join(here, '../app/useAppNavigation.ts'), 'utf8')
    assert.match(appRoot, /resolveStudioStoreMiss\(/)
    assert.match(nav, /resolveStudioStoreMiss\(/)
  })

  it('openChat option forces chat even when has messages', () => {
    assert.deepEqual(initialStudioPanelState(true, { openChat: true }), {
      panel: 'chat',
      restorePanel: 'chat',
    })
    assert.deepEqual(initialStudioPanelState(false, { openChat: true }), {
      panel: 'stowed',
      restorePanel: 'chat',
    })
  })

  it('simpleMode opens unified hud instead of chat once messages exist', () => {
    assert.deepEqual(initialStudioPanelState(false, { simpleMode: true }), {
      panel: 'stowed',
      restorePanel: 'hud',
    })
    assert.deepEqual(
      initialStudioPanelState(true, { simpleMode: true, openChat: true }),
      {
        panel: 'hud',
        restorePanel: 'hud',
      },
    )
    assert.deepEqual(initialStudioPanelState(true, { simpleMode: true }), {
      panel: 'stowed',
      restorePanel: 'hud',
    })
  })

  it('shouldShowCreateSheet covers create IM including messages', () => {
    assert.equal(
      shouldShowCreateSheet({ hasMessages: false, busy: false }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: false,
        busy: false,
        createGuidePhase: 'pickExample',
      }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({ hasMessages: true, busy: false }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({ hasMessages: false, busy: true }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: false,
        busy: false,
        createGuidePhase: 'suggestModify',
      }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: false,
        busy: false,
        intent: 'edit',
      }),
      true,
    )
  })

  it('shouldShowEmptyCreatePicker never mounts a picker card', () => {
    assert.equal(
      shouldShowEmptyCreatePicker({
        showCreateSheet: true,
        awaitingUser: false,
      }),
      false,
    )
    assert.equal(
      shouldShowEmptyCreatePicker({
        showCreateSheet: true,
        awaitingUser: false,
        hasMessages: false,
      }),
      false,
    )
  })

  it('shouldShowCreateSheet stays on during brief', () => {
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: false,
        busy: true,
        createBriefActive: true,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: true,
        busy: false,
        createBriefActive: true,
      }),
      true,
    )
  })

  it('shouldShowCreateSheet always uses create sheet 顶栏 (rail retired)', () => {
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: false,
        busy: false,
        intent: 'edit',
      }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: true,
        busy: false,
        intent: 'edit',
        pendingCreate: false,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: false,
        busy: false,
        pendingCreate: false,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: false,
        busy: false,
        intent: 'new',
        pendingCreate: true,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: true,
        busy: false,
        intent: 'new',
        pendingCreate: false,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateSheet({
        hasMessages: true,
        busy: false,
        intent: 'draft',
        pendingCreate: false,
      }),
      true,
    )
  })

  it('shrinks chat to hud without changing restore until stow', () => {
    const chat: StudioPanelState = { panel: 'chat', restorePanel: 'chat' }
    const hud = shrinkToHud(chat)
    assert.equal(hud.panel, 'hud')
    assert.equal(hud.restorePanel, 'chat')
    assert.deepEqual(shrinkToHud(hud), hud)
  })

  it('stows chat and restores chat from modify when busy', () => {
    const chat: StudioPanelState = { panel: 'chat', restorePanel: 'chat' }
    const stowed = stowPanel(chat)
    assert.deepEqual(stowed, { panel: 'stowed', restorePanel: 'chat' })
    assert.deepEqual(restoreFromModify(stowed, true), {
      panel: 'chat',
      restorePanel: 'chat',
    })
  })

  it('stows hud and restores hud from modify when busy', () => {
    const hud: StudioPanelState = { panel: 'hud', restorePanel: 'chat' }
    const stowed = stowPanel(hud)
    assert.deepEqual(stowed, { panel: 'stowed', restorePanel: 'hud' })
    assert.deepEqual(restoreFromModify(stowed, true), {
      panel: 'hud',
      restorePanel: 'hud',
    })
  })

  it('restores chat from modify when not busy even if restorePanel is hud', () => {
    const stowed: StudioPanelState = { panel: 'stowed', restorePanel: 'hud' }
    assert.deepEqual(restoreFromModify(stowed, false), {
      panel: 'chat',
      restorePanel: 'hud',
    })
  })

  it('simpleMode restoreFromModify always opens hud', () => {
    const stowed: StudioPanelState = { panel: 'stowed', restorePanel: 'chat' }
    assert.deepEqual(restoreFromModify(stowed, false, { simpleMode: true }), {
      panel: 'hud',
      restorePanel: 'hud',
    })
    assert.deepEqual(restoreFromModify(stowed, true, { simpleMode: true }), {
      panel: 'hud',
      restorePanel: 'hud',
    })
  })

  it('awaitingUser restoreFromModify opens hud without scrim chat', () => {
    const stowed: StudioPanelState = { panel: 'stowed', restorePanel: 'chat' }
    assert.deepEqual(
      restoreFromModify(stowed, false, { awaitingUser: true }),
      {
        panel: 'hud',
        restorePanel: 'hud',
      },
    )
  })

  it('openAskHud forces compact hud for feedback', () => {
    assert.deepEqual(openAskHud({ panel: 'chat', restorePanel: 'chat' }), {
      panel: 'hud',
      restorePanel: 'hud',
    })
    assert.deepEqual(openAskHud({ panel: 'stowed', restorePanel: 'chat' }), {
      panel: 'hud',
      restorePanel: 'hud',
    })
  })

  it('openSimpleHud forces hud panel', () => {
    assert.deepEqual(openSimpleHud({ panel: 'stowed', restorePanel: 'chat' }), {
      panel: 'hud',
      restorePanel: 'hud',
    })
    assert.deepEqual(openSimpleHud({ panel: 'chat', restorePanel: 'chat' }), {
      panel: 'hud',
      restorePanel: 'hud',
    })
  })

  it('expandHudToChat opens conversational dialog', () => {
    const hud: StudioPanelState = { panel: 'hud', restorePanel: 'hud' }
    assert.deepEqual(expandHudToChat(hud), {
      panel: 'chat',
      restorePanel: 'hud',
    })
  })

  it('openChat forces chat panel', () => {
    assert.equal(openChat({ panel: 'stowed', restorePanel: 'hud' }).panel, 'chat')
    assert.equal(openChat({ panel: 'hud', restorePanel: 'hud' }).panel, 'chat')
  })

  it('restoreFromModify is no-op when not stowed', () => {
    const chat: StudioPanelState = { panel: 'chat', restorePanel: 'chat' }
    assert.deepEqual(restoreFromModify(chat, false), chat)
    assert.deepEqual(restoreFromModify(chat, true), chat)
  })

  it('stowPanel is no-op when already stowed', () => {
    const stowed: StudioPanelState = { panel: 'stowed', restorePanel: 'hud' }
    assert.deepEqual(stowPanel(stowed), stowed)
  })

  it('keeps create-IM parking table surfaces on the Studio tree', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readStudioViewSource()
    const sheet = readFileSync(
      join(here, '../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    const pickerPath = join(here, '../components/CreateGuideExamplePicker.tsx')
    assert.equal(existsSync(pickerPath), false)
    assert.match(view, /studio-create-im-actions/)
    assert.match(view, /dispatchCreateImIntent/)
    assert.doesNotMatch(view, /CreateGuideExamplePicker/)
    assert.match(view, /StudioAskHud/)
    assert.match(view, /StudioModifyPanel/)
    assert.match(view, /shouldWriteCreatePersist/)
    assert.match(view, /resolveCreatePersistDocument/)
    assert.match(view, /stampCreateDiscussionPersist/)
    assert.match(view, /saveCreateDiscussion/)
    assert.match(sheet, /resolveCreateSaveCaption/)
    assert.match(sheet, /studio-create-sheet-save-status/)
    assert.match(sheet, /dataCreateExecuting=\{/)
    assert.match(sheet, /testId="create-work-sheet"/)
    assert.doesNotMatch(sheet, /workPhase/)
    assert.doesNotMatch(sheet, /studio.createIm.workPhase/)
    assert.doesNotMatch(sheet, /内部模式/)
    assert.doesNotMatch(sheet, /讨论模式/)
    assert.doesNotMatch(sheet, /workPhase\.discuss/)
    assert.doesNotMatch(view, /workPhase=\{/)
    assert.doesNotMatch(sheet, /studio-create-sheet-use|data-testid="create-use"/)
    assert.doesNotMatch(sheet, /studio-create-sheet-name/)
    assert.match(sheet, /studio-create-sheet-head-stack/)
    assert.match(sheet, /<PageBackButton[\s\S]*?label=\{/)
    assert.doesNotMatch(sheet, /runner-back-home/)
    const modifyHead = readFileSync(
      join(here, '../views/studio/StudioModifyPanelHead.tsx'),
      'utf8',
    )
    assert.match(modifyHead, /<PageBackButton/)
    assert.doesNotMatch(modifyHead, /runner-back-home/)
    assert.doesNotMatch(sheet, /setCreatePlanName/)
    assert.doesNotMatch(sheet, /onClick=\{onRename\}/)
    assert.doesNotMatch(sheet, /previewCommands/)
    assert.doesNotMatch(view, /data-testid="create-preview-commands"/)
    assert.doesNotMatch(view, /data-testid="create-preview-open-app"/)
    assert.doesNotMatch(sheet, /createSaveActionI18nKey/)
    assert.doesNotMatch(sheet, /studio-create-sheet-save[^-]/)
    assert.doesNotMatch(sheet, /studio.rename.fieldLabel/)
    assert.doesNotMatch(sheet, /TextInput/)
    assert.doesNotMatch(sheet, /createSaveStatusI18nKey/)
    assert.doesNotMatch(sheet, /自动保存/)
    assert.doesNotMatch(view, /不用担心/)
    assert.doesNotMatch(sheet, /离开会/)
    assert.match(view, /createImOpUser\(\s*'idea'/)
    assert.match(view, /createImResult\(\s*'idea'/)
    const run = readStudioAgentRunSource()
    assert.match(run, /createChoiceMessage\(/)
    assert.match(
      readFileSync(join(here, './studio/createImSnapshots.ts'), 'utf8'),
      /applyPrefsChoiceWrite\(/,
    )
    assert.match(view, /createImBarTarget\.kind === 'brief'/)
    assert.match(view, /onForkCreate/)
    const launcher = readFileSync(
      join(here, '../app/useStudioLauncher.ts'),
      'utf8',
    )
    assert.match(launcher, /beginNewAppStudio/)
    assert.match(launcher, /studioCreateConnectTarget/)
    assert.match(launcher, /isByokUiEnabled\(\)/)
    assert.doesNotMatch(
      launcher,
      /if \(isCloudEnabled\(\) && !getCloudSessionToken\(\)\) \{\s*navigateView\('invite'/,
    )
    assert.match(launcher, /autoSubmit: opts\?\.autoSubmit/)
    // New chat: do not hang pending on the chats list before openStudio navigates.
    const beginAt = launcher.indexOf('const beginNewAppStudio')
    const beginEnd = launcher.indexOf('const quickCreate', beginAt)
    const beginBlock = launcher.slice(beginAt, beginEnd)
    assert.doesNotMatch(beginBlock, /setPendingCreateId/)
    assert.doesNotMatch(beginBlock, /setPendingDraftApp/)
    assert.match(beginBlock, /intent: 'new'/)
    assert.match(launcher, /canOpenStudioWithoutHydrate\(/)
    assert.match(
      launcher,
      /if \(intent === 'new'\) \{\s*committingCreateIdRef\.current = null/s,
    )
    // Navigate before disk hydrate — chats→studio must not await getApp.
    assert.match(launcher, /const needsHydrate = !canOpenStudioWithoutHydrate/)
    assert.match(
      launcher,
      /navigateView\('studio'\)[\s\S]{0,1200}if \(needsHydrate\)/,
    )
    assert.match(
      launcher,
      /void hydrateListedApp\(sessionApp\)\.then/,
    )
    assert.doesNotMatch(
      launcher,
      /await hydrateListedApp\(picked\)/,
    )
    assert.match(view, /shouldShowCreateLuckyLanding/)
    const router = readFileSync(join(here, '../app/AppRouter.tsx'), 'utf8')
    assert.match(router, /autoSubmit=\{entry\.autoSubmit\}/)
    assert.doesNotMatch(view, /onProcess/)
    assert.match(view, /chipId === 'accept'/)
    assert.doesNotMatch(view, /setCreateSurface\('preview'\)/)
    assert.doesNotMatch(
      view,
      /emptyStarterPreviewRef\.current && !emptyStarterPreview/,
    )
    assert.match(view, /sessionActive \|\| overlayPreview/)
    assert.match(view, /\{showCreateSheet \?/)
    assert.doesNotMatch(view, /createProcessOpen/)
    assert.match(view, /StudioImTranscript/)
    const transcript = readFileSync(join(here, '../views/studio/StudioImTranscript.tsx'), 'utf8')
    assert.match(transcript, /aria-label=\{tr\('studio\.createIm\.process'\)\}/)
    assert.match(transcript, /title=\{tr\('studio\.createIm\.process'\)\}/)
    assert.match(sheet, /create-process-page/)
    assert.doesNotMatch(sheet, /onProcess/)
    assert.doesNotMatch(sheet, /AppIconBadge|studio-create-sheet-name/)
    assert.match(sheet, /--studio-create-foot/)
    assert.match(sheet, /lookButton/)
    assert.doesNotMatch(sheet, /CreateLookSplitButton/)
    assert.equal(
      existsSync(join(here, '../views/studio/CreateLookSplitButton.tsx')),
      false,
    )
    assert.match(sheet, /CreateWorkStage/)
    assert.doesNotMatch(sheet, /onPickLook/)
    assert.match(view, /lookButton=\{lookButton\}/)
    assert.match(view, /resolveCreateLookButton/)
    assert.match(view, /persistCreateReveal/)
    assert.doesNotMatch(view, /useVisible=/)
    assert.doesNotMatch(view, /useVisible=\{parkedUse/)
    assert.doesNotMatch(view, /createUseVisible\s*=\s*parkedUse/)
    assert.match(view, /createPreview=/)
    assert.doesNotMatch(view, /toggleCreateLook/)
    assert.match(view, /CreatePlanPin/)
    assert.match(view, /makeFollowUpSentRevision=\{makeFollowUpSentRevision\}/)
    assert.match(view, /const createPlanBody = \(\s*features\.showCreateGuide \?/)
    assert.match(view, /plan: \{ body: createPlanBody \}/)
    assert.doesNotMatch(sheet, /planPin|CreatePlanPin/)
    assert.match(sheet, /planFloor/)
    const planPage = readFileSync(
      join(here, '../light-app/pages.tsx'),
      'utf8',
    )
    assert.match(planPage, /studio-create-plan-floor/)
    assert.match(planPage, /floors\.plan\?\.body/)
    assert.doesNotMatch(sheet, /CreateSurfaceBar/)
    assert.match(view, /occludedByHost/)
    assert.match(view, /defaultCreatePage/)
    assert.match(view, /prevUsableCreatePlanRef/)
    assert.match(view, /shouldRevealCreatePlanSurface/)
    assert.match(view, /setCreatePage\('plan'\)/)
    assert.doesNotMatch(view, /prevPreviewAvailableRef/)
    assert.doesNotMatch(view, /shouldRevealCreatePreviewSurface/)
    const startNewChatAt = view.indexOf('const startNewChat')
    assert.notEqual(startNewChatAt, -1)
    const startNewChatSlice = view.slice(
      startNewChatAt,
      view.indexOf('const onThinkingChange', startNewChatAt),
    )
    assert.match(startNewChatSlice, /cutStudioSegmentIfDue\(/)
    assert.match(startNewChatSlice, /setCreatePage\('process'\)/)
    assert.doesNotMatch(
      startNewChatSlice,
      /setCreatePage\(DEFAULT_CREATE_PAGE\)/,
    )
    assert.doesNotMatch(view, /setCreateLook\('preview'\)/)
    assert.doesNotMatch(view, /isCreatePlanChatConfirmAsk\(pending\)/)
    assert.match(view, /emitStudioEvent/)
    assert.doesNotMatch(view, /offerCreatePlanChatConfirm/)
    assert.match(view, /previewCoversList = createStageShowsWork\(occupancy\)/)
    assert.match(view, /occupancy=\{occupancy\}/)
    assert.match(sheet, /CreateWorkStage/)
    assert.doesNotMatch(sheet, /studio-create-chat-cover/)
    assert.doesNotMatch(view, /createChatCoverOpen/)
    assert.doesNotMatch(sheet, /CreateChatPeek/)
    const planPin = readFileSync(
      join(here, '../views/studio/CreatePlanPin.tsx'),
      'utf8',
    )
    assert.doesNotMatch(view, /onEditPlan=\{openCreatePlanEditor\}/)
    assert.doesNotMatch(view, /create-look-chevron/)
    const planPanel = readFileSync(
      join(here, '../views/studio/CreatePlanPanel.tsx'),
      'utf8',
    )
    // Icon badge moved into MetaRows when CreatePlanPanel was split under the
    // 800-line guard. The panel still renders that row.
    const planMeta = readFileSync(
      join(here, '../views/studio/createPlan/MetaRows.tsx'),
      'utf8',
    )
    assert.match(planPanel, /CreatePlanRunBar/)
    assert.match(planPanel, /<MetaRows/)
    assert.match(planMeta, /AppIconBadge/)
    assert.doesNotMatch(planPanel, /studio.createPlan.iconSkip/)
    assert.doesNotMatch(planPanel, /create-plan-icon-skip/)
    assert.match(planPanel, /create-plan-dock/)
    assert.match(planPanel, /!readOnly/)
    assert.match(planPanel, /showRunBar/)
    assert.doesNotMatch(planPanel, /CreatePlanFootActions/)
    const footSlot = readFileSync(
      join(here, '../views/studio/createPlanFootSlot.tsx'),
      'utf8',
    )
    assert.match(footSlot, /className="host-action-bar"/)
    assert.match(footSlot, /create-plan-confirm/)
    assert.match(footSlot, /create-plan-auto-make-ask/)
    assert.match(footSlot, /studio.createPlan.autoMakeAsk/)
    assert.match(footSlot, /studio.createPlan.start/)
    assert.doesNotMatch(footSlot, /studio.createPlan.autoStartIn/)
    assert.doesNotMatch(footSlot, /create-plan-cancel/)
    assert.match(sheet, /create-plan-foot-actions/)
    assert.match(
      sheet,
      /hidden=\{page !== 'plan' && !keepPlanFoot\}/,
    )
    assert.match(planPanel, /studio-create-plan-group/)
    assert.match(planPanel, /studio.createPlan.actionGroup/)
    assert.match(planPanel, /create-plan-action-scope/)
    assert.match(planPanel, /studio-create-plan-add-row/)
    assert.match(planPanel, /addItemPlaceholder/)
    assert.doesNotMatch(planPanel, /create-plan-preview-open/)
    assert.doesNotMatch(planPanel, /PreviewRow/)
    assert.doesNotMatch(planPin, /create-plan-preview-open/)
    assert.doesNotMatch(planPin, /studio-create-plan-now/)
    assert.doesNotMatch(planPin, /onPreview/)
    assert.match(planPanel, /PlanWrapField/)
    assert.match(planPin, /appName/)
    assert.match(planPin, /studio-create-plan-pin-meta/)
    assert.doesNotMatch(planPin, /StatusMark/)
    assert.match(planPin, /listCreatePlanArchive/)
    assert.match(planPin, /appSpecHasBody/)
    assert.match(planPin, /onQuote/)
    assert.match(planPanel, /onQuote/)
    assert.match(planPanel, /createPlanQuoteMatches/)
    assert.match(planPanel, /itemId: item\.id/)
    assert.doesNotMatch(planPanel, /isQuoted\(item\.label\)/)
    assert.match(planPin, /liveSpec/)
    assert.match(planPin, /onSelect=\{onQuote\}/)
    assert.doesNotMatch(planPin, /onChange=\{onSpecChange\}/)
    assert.match(planPin, /files/)
    assert.doesNotMatch(planPin, /create-plan-doc-switch/)
    assert.match(view, /appName=\{app\.name\}/)
    assert.match(view, /files=\{app\.files\}/)
    assert.match(view, /planFloor=\{planFloor\}/)
    assert.doesNotMatch(view, /chatCoverOpen/)
    assert.match(planPanel, /shouldShowCreatePlanGoal/)
    assert.match(planPanel, /shouldShowCreatePlanMeta\(plan\)/)
    // Enter-to-submit moved into PlanWrapField with the plan-panel split.
    const planWrap = readFileSync(
      join(here, '../views/studio/createPlan/PlanWrapField.tsx'),
      'utf8',
    )
    assert.match(planWrap, /isFieldSubmitEnter/)
    assert.match(planPanel, /<PlanWrapField/)
    assert.doesNotMatch(planPanel, /PreviewDeviceFrame|preview-device|is-bezel/)
    assert.match(planPanel, /addCreatePlanItem/)
    assert.match(planPanel, /removeCreatePlanItem/)
    assert.match(planPanel, /setCreatePlanItemLabel/)
    assert.match(planPanel, /setCreatePlanItemOpinions/)
    assert.match(planPanel, /setCreatePlanMetaOpinions/)
    assert.match(planPanel, /setCreatePlanNeedOpinions/)
    assert.match(planPanel, /kind === 'meta'/)
    assert.doesNotMatch(view, /studio-im-process-modal/)
    assert.doesNotMatch(view, /createPlanEditorOpen/)
    assert.match(view, /requireSessionActions\(pluginHost\)\.confirmPlan\(\)/)
    const previewOverlays = view.match(
      /overlays=\{\s*isolatePreview \? undefined : \([\s\S]*?<\/>\s*\)\s*\}/,
    )
    assert.ok(previewOverlays)
    assert.doesNotMatch(previewOverlays[0], /CreatePlanPanel/)
    assert.match(view, /filesForPreviewRain/)
    assert.match(view, /nativeRain=\{nativeRain\}/)
    assert.doesNotMatch(view, /if \(next === 'plan'\)/)
    assert.doesNotMatch(view, /lookKind === 'plan'/)
    assert.match(
      view,
      /setCreatePreviewMode\('im'\)/,
    )
    assert.doesNotMatch(view, /studio-create-preview-bar/)
    const css = readStudioCss()
    assert.match(css, /\.studio-create-sheet-save-status\[data-status='failed'\]/)
    assert.doesNotMatch(css, /\.studio-create-sheet-save\[data-status/)
    assert.match(css, /is-create-preview-framed \.studio-create-sheet/)
    assert.match(css, /--studio-create-foot/)
    const createHeadRule = css.match(/\.studio-create-sheet-head \{[^}]+\}/)
    assert.ok(createHeadRule)
    // The head sits on the glass sheet and paints nothing of its own.
    assert.match(createHeadRule[0], /background:\s*transparent/)
    assert.match(createHeadRule[0], /flex-direction:\s*column/)
    assert.doesNotMatch(createHeadRule[0], /grid-template-columns/)
    const createHeadRowRule = css.match(/\.studio-create-sheet-head-row \{[^}]+\}/)
    assert.ok(createHeadRowRule)
    assert.match(
      createHeadRowRule[0],
      /grid-template-columns:\s*minmax\(max-content,\s*1fr\) minmax\(0,\s*max-content\) minmax\(max-content,\s*1fr\)/,
    )
    assert.doesNotMatch(css, /\.studio-create-sheet-name/)
    assert.match(
      css,
      /\.studio-create-sheet-head-row > \.sepzok-companion-commands\.is-tabs \{[^}]*width:\s*min\(100%,\s*12\.5rem\)/,
    )
    const saveStatusRule = css.match(/\.studio-create-sheet-save-status \{[^}]+\}/)
    assert.ok(saveStatusRule)
    assert.match(saveStatusRule[0], /font-size:\s*0\.68rem/)
    assert.match(saveStatusRule[0], /text-align:\s*center/)
    assert.match(saveStatusRule[0], /width:\s*fit-content/)
    assert.doesNotMatch(saveStatusRule[0], /min-height/)
    assert.match(css, /\.studio-create-sheet-head-stack \{/)
    assert.doesNotMatch(css, /runner-back-home/)
    const createFootRule = css.match(/\.studio-create-sheet-foot \{[^}]+\}/)
    assert.ok(createFootRule)
    assert.match(createFootRule[0], /background:\s*transparent/)
    assert.match(css, /\.studio-create-plan-foot-actions\[hidden\]/)
    const componentsCss = readComponentsCss()
    assert.match(
      componentsCss,
      /^\.btn-ghost \{\s*background-color:\s*transparent;\s*background-image:\s*none;/m,
    )
    assert.doesNotMatch(css, /\.btn-ghost \{[^}]*background(?:-color|-image)?:/)
    assert.match(css, /\.studio-create-plan \{/)
    assert.doesNotMatch(css, /\.studio-create-plan \{[^}]*position:\s*absolute/)
    assert.doesNotMatch(css, /\.studio-create-plan \{[^}]*inset:\s*0/)
    const createSheetRule = css.match(/\.studio-create-sheet \{[^}]+\}/)
    assert.ok(createSheetRule)
    assert.match(createSheetRule[0], /min-width:\s*0/)
    assert.match(createSheetRule[0], /max-width:\s*100%/)
    const planPinRule = css.match(/\.studio-create-plan-pin \{[^}]+\}/)
    assert.ok(planPinRule)
    assert.doesNotMatch(planPinRule[0], /position:\s*sticky/)
    assert.match(planPinRule[0], /max-width:\s*min\(36rem,\s*100%\)/)
    // Width is fixed by the column, not by the widest row (no `width: auto`).
    assert.match(planPinRule[0], /^\s*width:\s*min\(36rem,\s*100%\)/m)
    assert.doesNotMatch(planPinRule[0], /^\s*width:\s*(auto|fit-content|max-content)/m)
    assert.match(planPinRule[0], /background:\s*transparent/)
    assert.match(planPinRule[0], /border:\s*0/)
    assert.doesNotMatch(planPinRule[0], /border:\s*1px solid/)
    assert.match(css, /\.studio-create-sheet-actions \{/)
    assert.match(css, /\.studio-create-auto-make-ask \{/)
    assert.doesNotMatch(css, /\.studio-create-auto-make-ask-text/)
    assert.match(css, /\.studio-create-plan-floor \{/)
    assert.match(css, /\.studio-create-stage \{/)
    assert.match(css, /\.studio-create-plan-goal-title \{/)
    assert.doesNotMatch(css, /\.studio-create-drawer \{/)
    assert.doesNotMatch(css, /max-height:\s*min\(52%,\s*28rem\)/)
    const peerRule =
      css.match(/\.studio-create-peer-page \{[\s\S]*?\n\}/)?.[0] ?? ''
    assert.match(peerRule, /display:\s*flex/)
    assert.match(peerRule, /min-height:\s*0/)
    assert.match(
      css,
      /\.studio-create-peer-page\.is-process-page\s+\.studio-create-process-floor\s*\{[^}]*overflow:\s*hidden/s,
    )
    // Dead pager page class must not own the face layout.
    assert.doesNotMatch(
      css,
      /\.studio-create-page\.is-process-page\s+\.studio-create-process-floor/,
    )
    assert.doesNotMatch(css, /\.studio-create-pager \{/)
    assert.doesNotMatch(css, /\.studio-create-surface-bar \{/)
    assert.doesNotMatch(css, /\.studio-create-chat-peek \{/)
    assert.doesNotMatch(css, /\.studio-create-chat-dock \{/)
    assert.doesNotMatch(css, /\.studio-create-surface-switch \{/)
    const footRuleOverflow = css.match(/\.studio-create-sheet-foot \{[^}]+\}/)
    assert.ok(footRuleOverflow)
    assert.match(footRuleOverflow[0], /grid-template-columns:\s*minmax\(0,\s*1fr\)/)
    assert.match(footRuleOverflow[0], /overflow-x:\s*clip/)
    assert.match(footRuleOverflow[0], /min-width:\s*0/)
    assert.doesNotMatch(css, /\.studio-create-plan-now \{/)
    assert.match(css, /is-create-preview-framed \.studio-preview-host/)
    assert.doesNotMatch(
      css,
      /\.studio\.is-create-preview-framed \.studio-create-plan-floor \{/,
    )
    assert.match(footSlot, /variant="primary"/)
    assert.doesNotMatch(planPanel, /variant="danger"/)
    const surfaces = readFileSync(
      join(here, 'studio/createSurfaces.ts'),
      'utf8',
    )
    assert.match(surfaces, /CreatePageId/)
    assert.match(surfaces, /CreateStageOccupancy/)
    assert.match(surfaces, /isCreatePreviewUsable/)
    assert.match(surfaces, /resolveCreateStageOccupancy/)
    assert.match(surfaces, /shouldRevealCreatePreviewSurface/)
    assert.match(surfaces, /createStageShowsWork/)
    // Look-button preview follows a non-empty starter, not the preview occupancy.
    // b288a1773 folded the old Use control into the bottom run path.
    assert.match(view, /hasPreview: !isEmptyStarterApp\(livePreviewFiles\)/)
    assert.doesNotMatch(view, /hasPreview: occupancy === 'preview'/)
    assert.match(view, /occupancy === 'preview' &&/)
    assert.doesNotMatch(surfaces, /CREATE_SURFACE_TABS/)
    assert.doesNotMatch(surfaces, /id: 'chat'/)
    const sheetHead = sheet.slice(0, sheet.indexOf('studio-create-sheet-body'))
    assert.doesNotMatch(sheetHead, /CreateSurfaceBar/)
    assert.doesNotMatch(sheetHead, /create-surface-switch/)
    assert.ok(
      sheetHead.indexOf('<PageBackButton') <
        sheetHead.indexOf('placement="tabs"'),
    )
    assert.ok(
      sheetHead.indexOf('placement="tabs"') <
        sheetHead.indexOf('studio-create-sheet-head-actions'),
    )
    assert.ok(
      sheetHead.lastIndexOf('studio-create-sheet-head-actions') <
        sheetHead.indexOf('studio-create-sheet-save-status'),
    )
    const sheetFoot = sheet.slice(sheet.indexOf('studio-create-sheet-foot'))
    assert.doesNotMatch(sheetFoot, /CreateSurfaceBar/)
    assert.match(sheetFoot, /StudioComposer/)
    const planPickerRule = css.match(/\.studio-create-plan-icon-picker \{[^}]+\}/)
    assert.ok(planPickerRule)
    assert.match(planPickerRule[0], /max-height:\s*132px/)
    assert.match(planPickerRule[0], /overflow:\s*auto/)
    assert.doesNotMatch(css, /is-create-process/)
    assert.doesNotMatch(
      css,
      /is-create-preview-framed \.studio-create-sheet,\s*\.studio\.is-create-preview-full \.studio-create-sheet \{\s*display:\s*none/,
    )
    assert.match(view, /chrome.createGuide.brief.start/)
  })

  it('create IM composer send goes to the creation model, not a sidecar intent', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readStudioViewSource()
    const transcript = readFileSync(
      join(here, '../views/studio/StudioImTranscript.tsx'),
      'utf8',
    )
    const live = readFileSync(
      join(here, '../views/studio/StudioImProcessLive.tsx'),
      'utf8',
    )
    const css = readStudioCss()
    assert.match(view, /createImListBusy\(/)
    assert.match(view, /sendPending/)
    assert.match(view, /busy: createImWorking/)
    assert.match(view, /busy=\{createImWorking\}/)
    assert.match(view, /isCreateImCommandEnabled\(/)
    assert.match(view, /disabled=\{!commandEnabled\}/)
    const stopCreate = view.slice(view.indexOf('onStop: () =>'), view.indexOf('hasLiveAsk:'))
    assert.doesNotMatch(stopCreate, /ideaAbortRef/)
    assert.doesNotMatch(stopCreate, /intentAbortRef/)
    assert.match(stopCreate, /stopRun\(\)/)
    assert.doesNotMatch(view, /classifyCreateImIntent/)
    assert.doesNotMatch(view, /handleCreateImComposerSend/)
    assert.doesNotMatch(view, /interceptCreateImSend/)
    assert.doesNotMatch(view, /intentBusy/)
    const firstSend = view.indexOf('onSend: () => {')
    const secondSend = view.indexOf('onSend: () => {', firstSend + 1)
    assert.ok(firstSend >= 0)
    assert.ok(secondSend > firstSend)
    const firstBody = view.slice(firstSend, view.indexOf('},', firstSend))
    const secondBody = view.slice(secondSend, view.indexOf('},', secondSend))
    assert.match(firstBody, /sendCreateComposer\(\)/)
    assert.match(secondBody, /sendCreateComposer\(\)/)
    assert.doesNotMatch(firstBody, /classifyCreateImIntent/)
    assert.doesNotMatch(secondBody, /classifyCreateImIntent/)
    assert.match(view, /matchCreateImIntent\(composerDraft, \[/)
    assert.match(view, /\.\.\.createImBarActionList,/)
    assert.match(view, /ideaActionCatalog\.flatMap/)
    assert.match(transcript, /studio-im-process\$\{running \? ' is-running'/)
    assert.match(live, /PendingDots/)
    assert.match(live, /studio-im-pending-dots/)
    assert.match(live, /ProcessLiveLine/)
    assert.match(live, /studio-im-live/)
    assert.match(live, /useStudioLlmLive/)
    assert.match(
      live,
      /processStalledRunningLiveText\(\{/,
    )
    assert.doesNotMatch(view, /subscribeAgentLlmLivePreview/)
    assert.doesNotMatch(view, /liveLine=\{\s*liveLlmPreview/)
    assert.doesNotMatch(view, /liveKind=\{liveLlmKind\}/)
    assert.doesNotMatch(view, /getAgentLlmLivePreview/)
    const liveAt = view.indexOf('<StudioImTranscript')
    const liveBlock = view.slice(liveAt, view.indexOf('awaitingUser={awaitingUser}', liveAt))
    assert.doesNotMatch(liveBlock, /liveLlmPreview/)
    assert.doesNotMatch(liveBlock, /studio\.hud\.plain\.companion\.thinking/)
    assert.match(css, /studio-im-pending-dots/)
    assert.match(css, /studio-hud-dot-bounce/)
    assert.match(css, /studio-im-live-shine/)
    assert.match(css, /studio-im-live-ripple/)
    assert.match(css, /--studio-im-live-wave/)
    assert.match(css, /\.studio-im-live\.is-overflow \.studio-im-live-marquee/)
    assert.doesNotMatch(view, /系统正在处理/)
    assert.doesNotMatch(transcript, /系统正在处理/)
    assert.doesNotMatch(live, /系统正在处理/)
    assert.match(view, /plusSecondaryItems/)
    assert.match(view, /composerVariant=\{awaitingUser \? 'ask' : 'full'\}/)
    assert.match(view, /formatSessionUsageLine/)
    assert.match(view, /autofixNote=\{autofixNote\}/)
    assert.match(view, /onDismissAutofixNote=\{dismissAutofixNote\}/)
    assert.match(view, /onDismissAutofixNote:\s*dismissAutofixNote/)
    assert.match(view, /<StudioProgressGateBar/)
    assert.match(view, /stopped=\{/)
    assert.match(view, /failed=\{app\.sessionDiagnostics\?\.stop\?\.reason === 'error'\}/)
    assert.match(view, /activeAskMessageId/)
    assert.match(view, /footAskPanel/)
  })

  it('earlier versions live on the history face, not in the sheet header', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const view = readStudioViewSource()
    const sheet = readFileSync(
      join(here, '../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    const panel = readFileSync(
      join(here, '../views/studio/CreateHistoryPanel.tsx'),
      'utf8',
    )
    const css = readStudioCss()
    assert.doesNotMatch(view, /StudioChromeHost/)
    assert.doesNotMatch(view, /StudioSideRail/)
    const sheetHead = sheet.slice(0, sheet.indexOf('studio-create-sheet-body'))
    // One entry for the app's earlier versions: the history face. No second
    // button in the header, no modal list owned by the view.
    assert.doesNotMatch(sheetHead, /onRestoreOlder|create-restore-older|studio-create-sheet-restore/)
    assert.doesNotMatch(view, /beginRestoreOlder|doRestoreOlder|restoreOlderOpen|setRestoreOlderRows/)
    assert.match(sheet, /data-testid="create-history-page"/)
    assert.match(sheet, /getCompanionPageBody\(LIGHT_APP_PAGE\.history\)/)
    assert.match(panel, /shouldOfferRestoreLookup\(app\)/)
    assert.match(panel, /listVersions\(\)/)
    assert.match(panel, /library\.official\.restoreOlderEmpty/)
    assert.match(panel, /library\.official\.restoreOlderAction/)
    assert.match(panel, /create-history-restore-confirm/)
    assert.match(view, /restoreNote=\{restoreNote\}/)
    assert.match(sheet, /\{restoreNote \?/)
    assert.match(view, /restoreAppVersionById/)
    assert.match(css, /\.studio-create-sheet-head-actions \{/)
    assert.match(
      css,
      /\.studio-create-sheet-head-actions \{[^}]*flex-wrap:\s*nowrap/,
    )
  })

  it('auto-submits any non-empty seedDraft by default instead of leaving it in the composer', () => {
    assert.equal(resolveStudioAutoSubmit({ seedDraft: '帮我修改字体大小' }), true)
    assert.equal(resolveStudioAutoSubmit({ seedDraft: '做一个计时器', autoSubmit: true }), true)
    assert.equal(resolveStudioAutoSubmit({ seedDraft: '   ' }), false)
    assert.equal(resolveStudioAutoSubmit({}), false)
    assert.equal(
      resolveStudioAutoSubmit({ seedDraft: '帮我想个点子', ideaHandoff: true }),
      false,
    )
    assert.equal(
      resolveStudioAutoSubmit({ seedDraft: '分享草稿', autoSubmit: false }),
      false,
    )

    const here = dirname(fileURLToPath(import.meta.url))
    const launcher = readFileSync(join(here, '../app/useStudioLauncher.ts'), 'utf8')
    const prompt = readFileSync(join(here, './hostAssistant/prompt.ts'), 'utf8')
    const tools = readFileSync(join(here, './hostAssistant/tools.ts'), 'utf8')
    const actions = readFileSync(join(here, './hostAssistant/actions.ts'), 'utf8')
    assert.match(launcher, /resolveStudioAutoSubmit\(/)
    assert.doesNotMatch(prompt + tools + actions, /不自动发送|不要自动开工/)
  })
})
