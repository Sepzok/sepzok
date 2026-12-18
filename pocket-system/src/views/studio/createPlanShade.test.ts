import { readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  PLAN_SHADE_DISMISS_DY,
  shouldDismissPlanShade,
} from './createPlanShade.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('create plan face stays light', () => {
  const pin = readFileSync(join(here, 'CreatePlanPin.tsx'), 'utf8')
  const css = readStudioCss()

  it('puts the brand block before the making line, set apart from the text', () => {
    const work = pin.slice(pin.indexOf('data-testid="create-plan-work"'))
    assert.ok(
      work.indexOf('studio-create-plan-brand"') <
        work.indexOf('studio-create-plan-work-text'),
    )
    assert.match(work, /src="\/favicon\.svg"/)
    assert.match(work, /tr\('chrome\.brand\.mark'\)/)
    const brand = css.match(/\.studio-create-plan-brand \{[^}]+\}/)
    assert.ok(brand)
    assert.match(brand[0], /background:\s*#111827/)
    assert.match(brand[0], /font-weight:\s*700/)
    assert.match(brand[0], /color:\s*rgb\(var\(--glass-lift-rgb\)\);/)
  })

  it('pulses the brand mark in place while making, without vertical bounce', () => {
    assert.match(
      css,
      /\.studio-create-plan-work\.is-making\s+\.studio-create-plan-brand-logo\s*\{[^}]*studio-create-plan-brand-pulse/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-plan-work\.is-making\s+\.studio-create-plan-brand-logo\s*\{[^}]*studio-think-bounce/,
    )
    const pulseAt = css.indexOf('@keyframes studio-create-plan-brand-pulse')
    assert.ok(pulseAt >= 0)
    const pulseKf = css.slice(pulseAt, pulseAt + 280)
    assert.match(pulseKf, /opacity:\s*0\.88/)
    assert.match(pulseKf, /scale\(1\.03\)/)
    assert.doesNotMatch(pulseKf, /translateY/)
  })

  it('shares one slim row for status and edition instead of two', () => {
    const masthead = pin.slice(
      pin.indexOf('<header className="studio-create-plan-masthead"'),
      pin.indexOf('</header>'),
    )
    assert.match(masthead, /create-plan-work/)
    assert.match(masthead, /create-plan-version/)
    const rule = css.match(/\.studio-create-plan-masthead \{[^}]+\}/)
    assert.ok(rule)
    assert.match(rule[0], /display:\s*flex/)
    assert.doesNotMatch(rule[0], /display:\s*grid/)
  })

  it('keeps the stop key a tinted key with a glyph, not a red-outlined slab', () => {
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
    assert.match(sheet, /create-foot-stop/)
    assert.match(
      css,
      /studio-create-plan-live-bar-stop \.btn::before[\s\S]*content:\s*''/,
    )
    const rule = css.match(
      /\.studio-create-foot-float > \.studio-create-foot-stop \.btn,[\s\S]*?studio-create-plan-live-bar-stop \.btn[\s\S]*?\{[^}]+\}/,
    )
    assert.ok(rule)
    assert.match(rule[0], /background:\s*color-mix/)
    assert.match(rule[0], /border-radius:\s*var\(--glass-radius-seg\)/)
  })
})

describe('createPlanShade', () => {
  it('dismisses only on a clear upward swipe', () => {
    assert.equal(shouldDismissPlanShade(200, 200 - PLAN_SHADE_DISMISS_DY), true)
    assert.equal(shouldDismissPlanShade(200, 200 - PLAN_SHADE_DISMISS_DY + 1), false)
    assert.equal(shouldDismissPlanShade(200, 240), false)
  })

  it('keeps the plan as a document floor, not a drop sheet over the phone', () => {
    const pin = readFileSync(join(here, 'CreatePlanPin.tsx'), 'utf8')
    const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
    const panel = [
      readFileSync(join(here, 'CreatePlanPanel.tsx'), 'utf8'),
      readFileSync(join(here, 'createPlan/PlanWrapField.tsx'), 'utf8'),
      readFileSync(join(here, 'createPlan/MetaRows.tsx'), 'utf8'),
      readFileSync(join(here, 'createPlan/FeatureItemRow.tsx'), 'utf8'),
      readFileSync(join(here, 'createPlan/PlanGroupBlock.tsx'), 'utf8'),
      readFileSync(join(here, 'createPlan/SelectableRow.tsx'), 'utf8'),
      readFileSync(join(here, 'createPlan/StatusMark.tsx'), 'utf8'),
    ].join('\n')
    const css = readStudioCss()
    assert.doesNotMatch(sheet, /planPin|CreatePlanPin/)
    assert.match(sheet, /planFloor/)
    assert.match(pin, /studio.createPlan.editionNth/)
    assert.match(pin, /listCreatePlanArchive/)
    assert.doesNotMatch(pin, /createPlanArchiveBrowsable/)
    assert.match(pin, /createPlanEdition\(plan\) <= 1/)
    // Earlier editions and the blueprint are read on the history face. The plan
    // face only names the edition it shows.
    assert.doesNotMatch(pin, /ActionMenu|create-plan-archive-subface/)
    assert.doesNotMatch(pin, /\bModal\b/)
    assert.match(pin, /studio-create-plan-version is-static/)
    const history = readFileSync(join(here, 'CreateHistoryPanel.tsx'), 'utf8')
    assert.match(history, /createPlanArchiveBrowsable/)
    assert.match(history, /create-plan-archive-subface/)
    assert.match(history, /studio.createPlan.versionCurrent/)
    assert.match(history, /studio.createPlan.spec/)
    assert.match(pin, /files\?:/)
    assert.match(pin, /readOnly/)
    assert.doesNotMatch(pin, /create-plan-doc-switch/)
    assert.doesNotMatch(pin, /create-plan-doc-task/)
    assert.doesNotMatch(pin, /create-plan-doc-spec/)
    assert.doesNotMatch(pin, /onSpecChange/)
    assert.match(pin, /CreateSpecPanel/)
    assert.match(pin, /CreatePlanPanel/)
    assert.match(pin, /onSelect=\{onQuote\}/)
    assert.match(pin, /readOnly/)
    assert.match(pin, /showRunBar=\{false\}/)
    assert.match(pin, /shouldAutoStartCreatePlan/)
    assert.match(pin, /shouldSendCreatePlanMakeFollowUp/)
    assert.match(pin, /isEmptyStarterApp/)
    assert.match(pin, /makeFollowUpSentRevision/)
    assert.match(pin, /resolveCreatePlanFootChrome/)
    assert.match(pin, /onPlanFootConfirm/)
    assert.doesNotMatch(pin, /CreatePlanAutoMakeAskBar/)
    assert.match(pin, /if \(busy \|\| paused\) return/)
    assert.match(pin, /busyHeldRevision/)
    assert.match(pin, /setBusyHeldRevision/)
    assert.doesNotMatch(
      pin,
      /setAutoHeldRevision\(\(cur\) => \(cur === revision \? cur : revision\)\)/,
    )
    assert.match(pin, /if \(autoHeldRevision === revision && autoStart\) return/)
    assert.match(pin, /onAutoMakeStarted/)
    assert.match(pin, /registerCompanionPageHead/)
    assert.match(pin, /LIGHT_APP_PAGE\.plan/)
    const masthead = pin.slice(
      pin.indexOf('<header className="studio-create-plan-masthead"'),
      pin.indexOf('</header>', pin.indexOf('<header className="studio-create-plan-masthead"')),
    )
    assert.doesNotMatch(masthead, /studio-plan-view-toggle/)
    assert.doesNotMatch(masthead, /studio-create-plan-pin-title/)
    assert.doesNotMatch(masthead, /studio-create-plan-masthead-logo/)
    assert.match(masthead, /studio-create-plan-pin-meta/)
    assert.match(masthead, /studio-create-plan-version/)
    assert.doesNotMatch(masthead, /ActionMenu/)
    assert.match(pin, /isManualCreatePageOpenPending/)
    assert.match(pin, /CREATE_PLAN_AUTO_START_WAIT_MS/)
    assert.match(pin, /window\.setTimeout/)
    assert.match(pin, /onHoldAutoStartWait/)
    assert.doesNotMatch(pin, /CREATE_PLAN_AUTO_START_WAIT_MS\s*=/)
    assert.doesNotMatch(pin, /autoStartLeftSec/)
    assert.doesNotMatch(
      pin,
      /if \(!isCreatePlanAutoStartWaitComplete\(autoStartWaitStartedAtMs\)\) return/,
    )
    assert.doesNotMatch(pin, /onDraftChange/)
    assert.doesNotMatch(pin, /data-testid="create-plan-sheet"/)
    assert.doesNotMatch(pin, /data-testid="create-plan-backdrop"/)
    assert.doesNotMatch(pin, /data-testid="create-plan-grabber"/)
    assert.match(pin, /studio-create-plan-masthead/)
    // The brand block leads the status line; no ring mark beside it.
    assert.doesNotMatch(pin, /StatusMark/)
    assert.match(pin, /create-plan-view-app/)
    assert.match(css, /\.studio-create-plan\.is-readonly \.studio-create-plan-group/)
    assert.match(css, /\.studio-create-plan\.is-readonly \.studio-create-plan-item::before/)
    assert.doesNotMatch(pin, /create-plan-preview-open/)
    assert.doesNotMatch(pin, /studio-create-plan-now/)
    assert.doesNotMatch(pin, /iconOpen/)
    assert.doesNotMatch(pin, /onPreview/)
    assert.match(panel, /APP_ICON_IDS\.map/)
    assert.doesNotMatch(panel, /create-plan-preview-open/)
    assert.doesNotMatch(panel, /PreviewRow/)
    assert.match(panel, /studio-create-plan-goal-title/)
    assert.match(panel, /shouldShowCreatePlanGoal/)
    assert.match(panel, /shouldShowCreatePlanMeta\(plan\)/)
    assert.match(panel, /studio.createPlan.actionGroup/)
    assert.match(panel, /create-plan-action-scope/)
    assert.match(panel, /scopeActions/)
    assert.match(pin, /scopeActions=\{scopeActions\}/)
    assert.doesNotMatch(
      pin.slice(pin.indexOf("viewing.kind === 'spec'")),
      /scopeActions=/,
    )
    assert.match(panel, /showMeta \?/)
    assert.match(
      panel,
      /!showMeta &&\s*groups.length === 0 &&\s*!\(scopeActions\?\.provide \|\| scopeActions\?\.invoke.length\)/,
    )
    assert.match(panel, /CreatePlanRunBar/)
    assert.match(panel, /<ol className="studio-create-plan-list"/)
    assert.match(panel, /studio-create-plan-add-row/)
    assert.match(panel, /!readOnly/)
    assert.doesNotMatch(panel, /CreatePlanFootActions/)
    assert.doesNotMatch(panel, /studio-create-plan-confirm/)
    assert.match(panel, /showRunBar/)
    assert.match(panel, /onQuote/)
    assert.match(panel, /createPlanQuoteMatches/)
    assert.match(panel, /itemId: item\.id/)
    assert.doesNotMatch(panel, /isQuoted\(item\.label\)/)
    assert.match(panel, /studio.createPlan.taskPlan/)
    assert.doesNotMatch(panel, /studio.createPlan.edit/)
    assert.doesNotMatch(panel, /请在对话里/)
    const footSlot = readFileSync(join(here, 'createPlanFootSlot.tsx'), 'utf8')
    assert.match(footSlot, /createPortal/)
    assert.match(footSlot, /if \(!slot\) return null/)
    assert.match(footSlot, /create-plan-auto-make-banner/)
    assert.doesNotMatch(footSlot, /create-plan-auto-make-stop/)
    assert.doesNotMatch(footSlot, /studio.createPlan.autoMakeStop/)
    assert.match(footSlot, /studio.createPlan.autoMakeAsk/)
    assert.match(footSlot, /studio.createPlan.start/)
    assert.doesNotMatch(footSlot, /studio.createPlan.autoMakeStartingIn/)
    assert.doesNotMatch(footSlot, /studio.createPlan.revertEdits/)
    assert.doesNotMatch(footSlot, /studio.createPlan.submitAndRun/)
    assert.doesNotMatch(footSlot, /studio.createPlan.run/)
    assert.doesNotMatch(footSlot, /studio.createPlan.cancel/)
    assert.match(sheet, /create-plan-foot-actions/)
    assert.match(sheet, /useStudioFootNodes\(sessionHost\)/)
    assert.match(sheet, /CreatePlanAutoMakeBanner/)
    assert.doesNotMatch(sheet, /onStopAutoMake/)
    const confirmUi = readFileSync(join(here, 'CreateFootConfirm.tsx'), 'utf8')
    assert.match(confirmUi, /create-foot-confirm-open/)
    assert.match(confirmUi, /create-foot-confirm-panel/)
    assert.match(confirmUi, /create-plan-confirm/)
    assert.match(confirmUi, /create-plan-auto-make-ask/)
    assert.match(confirmUi, /create-plan-auto-make-wait/)
    assert.match(confirmUi, /create-plan-auto-make-wait-hold/)
    assert.match(confirmUi, /create-plan-auto-make-wait-cancel/)
    assert.match(confirmUi, /autoMakeStartingIn/)
    assert.match(confirmUi, /autoMakeWaitHold/)
    assert.match(confirmUi, /create-plan-auto-make-wait-btn/)
    assert.match(confirmUi, /--wait-progress/)
    assert.match(confirmUi, /placeCreateFootConfirmPanel/)
    assert.match(confirmUi, /createFootConfirmAskKey/)
    assert.match(confirmUi, /ResizeObserver/)
    assert.doesNotMatch(confirmUi, /HostModalBackdrop/)
    assert.doesNotMatch(confirmUi, /from ['"].*Modal['"]/)
    const studioView = readStudioViewSource()
    assert.match(studioView, /resolveCreateFootConfirmSurface/)
    assert.match(studioView, /CreateFootConfirm/)
    assert.match(studioView, /onPlanFootConfirm=\{setPlanFootBridge\}/)
    assert.match(studioView, /const stopRun = useCallback/)
    assert.match(
      studioView,
      /stop\(\)\s*\n\s*setAutoMakeBanner\(false\)/,
    )
    assert.match(studioView, /onStop:\s*\(\)\s*=>\s*\{\s*\n\s*stopRun\(\)/)
    // Pin start / make-follow-up must host-make (not adopt) when an idea exists.
    const session = readFileSync(
      join(here, '../../light-app/createSession.ts'),
      'utf8',
    )
    const pages = readFileSync(join(here, '../../light-app/pages.tsx'), 'utf8')
    const activate = readFileSync(
      join(here, '../../light-app/activate.tsx'),
      'utf8',
    )
    assert.match(studioView, /requireSessionActions\(pluginHost\)\.confirmHostMake\(\)/)
    {
      const hostMakeAt = studioView.indexOf(
        'requireSessionActions(pluginHost).confirmHostMake()',
      )
      assert.ok(hostMakeAt >= 0)
      const block = studioView.slice(
        Math.max(0, hostMakeAt - 700),
        hostMakeAt + 320,
      )
      assert.match(block, /onConfirm=\{\(\) => \{/)
      assert.doesNotMatch(
        block,
        /setCreatePage\(\s*['"]process['"]\s*\)/,
        'start confirm stays on plan for PlanLiveBar',
      )
    }
    assert.match(session, /confirmCreatePlan\(rt,\s*\{\s*hostMake:\s*true\s*\}\)/)
    assert.doesNotMatch(sheet, /registerCompanionPageBody/)
    assert.match(pages, /data-testid="create-plan-page"/)
    assert.match(pages, /studio-create-plan-floor/)
    assert.match(pages, /floors\.plan\?\.body/)
    assert.match(studioView, /const createPlanBody = \(\s*features\.showCreateGuide \?/)
    assert.match(studioView, /plan: \{ body: createPlanBody \}/)
    assert.match(activate, /registerCompanionPageBody/)
    assert.match(activate, /opensStage: STAGE\.plan/)
    assert.match(activate, /isCreateContextSheetPeerStage/)
    assert.doesNotMatch(sheet, /ContextSheetSegment/)
    assert.match(sheet, /hidden=\{page !== 'plan' && !keepPlanFoot\}/)
    assert.match(sheet, /CreatePlanFootSlotContext.Provider/)
    assert.doesNotMatch(sheet, /StudioCreateProcessDock/)
    assert.doesNotMatch(sheet, /create-process-dock/)
    assert.match(sheet, /BaseChatPage/)
    const sheetFoot = sheet.slice(
      sheet.indexOf('className="studio-create-sheet-foot"'),
    )
    assert.doesNotMatch(sheetFoot, /StudioCreateProcessDock/)
    assert.match(sheetFoot, /studio-create-sheet-actions/)
    // The tabs live in the head and the steps in the toolbar; the foot only
    // carries the action bar, the plan slot and the composer.
    assert.doesNotMatch(sheetFoot, /AgentCompanionCommandStrip/)
    assert.ok(
      sheetFoot.indexOf('{actionBar}') <
        sheetFoot.indexOf('useStudioFootNodes(sessionHost)'),
    )
    assert.ok(
      sheetFoot.indexOf('useStudioFootNodes(sessionHost)') <
        sheetFoot.indexOf('create-plan-foot-actions'),
    )
    assert.ok(
      sheetFoot.indexOf('create-plan-foot-actions') <
        sheetFoot.indexOf('StudioComposer'),
    )
    assert.ok(sheetFoot.indexOf('StudioComposer') > 0)
    assert.equal(sheetFoot.indexOf('StudioCreateProcessDock'), -1)
    assert.doesNotMatch(sheetFoot, /previewCommands/)
    assert.match(pin, /onPlanFootConfirm/)
    assert.match(pin, /CreatePlanFootConfirmBridge/)
    assert.doesNotMatch(pin, /CreatePlanRunBar/)
    assert.doesNotMatch(pin, /CreatePlanAutoMakeAskBar/)
    assert.doesNotMatch(pin, /dirty=\{false\}/)
    assert.doesNotMatch(pin, /data-testid="create-plan-dock"/)
    assert.match(panel, /addCreatePlanItem/)
    assert.match(panel, /setCreatePlanItemStatus/)
    assert.match(panel, /setCreatePlanGroupDescription/)
    assert.match(panel, /isFieldSubmitEnter/)
    assert.match(panel, /function PlanWrapField[\s\S]*?<TextArea/)
    assert.doesNotMatch(
      panel.slice(panel.indexOf('function PlanWrapField')),
      /<TextInput/,
    )
    assert.match(panel, /enterKeyHint="enter"/)
    assert.match(panel, /fitTextareaToContent/)
    assert.match(panel, /shouldFlushCreatePlanDraft\(current, plan\)/)
    assert.match(
      panel,
      /useLayoutEffect\(\(\) => \{[\s\S]*?shouldFlushCreatePlanDraft/,
    )
    assert.doesNotMatch(panel, /wroteBackUsableRevRef/)
    assert.doesNotMatch(panel, /onChange\(\(\) => current\)/)
    assert.doesNotMatch(
      panel,
      /hasUsableCreatePlan\(current\) &&\s*\n\s*!hasUsableCreatePlan\(plan\)/,
    )
    const pinRule = css.match(/\.studio-create-plan-pin \{[^}]+\}/)
    assert.ok(pinRule)
    assert.doesNotMatch(pinRule[0], /position:\s*sticky/)
    assert.match(pinRule[0], /max-width:\s*min\(36rem,\s*100%\)/)
    // Width is fixed by the column, not by the widest row (no `width: auto`).
    assert.match(pinRule[0], /^\s*width:\s*min\(36rem,\s*100%\)/m)
    assert.doesNotMatch(pinRule[0], /^\s*width:\s*(auto|fit-content|max-content)/m)
    assert.match(pinRule[0], /background:\s*transparent/)
    assert.match(pinRule[0], /border:\s*0/)
    assert.doesNotMatch(pinRule[0], /border:\s*1px solid/)
    const leadRule = css.match(/\.studio-create-plan-pin-lead \{[^}]+\}/)
    assert.ok(leadRule)
    assert.match(leadRule[0], /align-items:\s*start/)
    assert.match(css, /\.studio-create-plan-version/)
    assert.match(css, /\.studio-create-plan-pin-meta/)
    assert.match(css, /\.studio-create-plan-work \.btn/)
    // Notes dock above the sheet so the app's own title row stays visible.
    const dock = css.match(
      /\.studio\.is-create-sheet[^{]*\.studio-transient-layer \{[^}]+\}/,
    )
    assert.ok(dock)
    assert.match(dock[0], /top:\s*auto/)
    assert.match(dock[0], /bottom:\s*calc\(var\(--context-sheet-height\)/)
    assert.match(css, /\.studio-create-plan-archive-modal/)
    assert.match(
      readFileSync(join(here, 'CreateHistoryPanel.tsx'), 'utf8'),
      /create-history-spec/,
    )
    const pickerRule = css.match(/\.studio-create-plan-icon-picker \{[^}]+\}/)
    assert.ok(pickerRule)
    assert.match(pickerRule[0], /max-height/)
    assert.match(pickerRule[0], /overflow:\s*auto/)
    const itemInput = css.match(
      /\.studio-create-plan-item-input\.field-textarea[\s\S]*?\{[^}]+\}/,
    )
    assert.ok(itemInput)
    assert.match(itemInput[0], /white-space:\s*pre-wrap/)
    assert.match(itemInput[0], /overflow-wrap:\s*anywhere/)
    assert.match(itemInput[0], /font-size:\s*16px/)
    // The edit field must occupy the label's box: same size and weight, no
    // padding or border, so tapping a row never moves or re-wraps its text.
    const itemEdit = css.match(
      /\.studio-create-plan-item-input\.field-textarea \{[^}]+\}/,
    )
    assert.ok(itemEdit)
    assert.match(itemEdit[0], /padding:\s*0;/)
    assert.match(itemEdit[0], /border:\s*0;/)
    assert.match(itemEdit[0], /font-size:\s*16px/)
    assert.match(itemEdit[0], /font-weight:\s*550/)
    assert.match(itemEdit[0], /line-height:\s*1\.4/)
    assert.match(
      css,
      /\.studio-create-plan:not\(\.is-readonly\) \.studio-create-plan-item-label \{\s*font-size:\s*16px/,
    )
    assert.match(css, /\.studio-create-plan-foot-actions\[hidden\]/)
    assert.match(css, /\.studio-create-plan-foot-actions:empty/)
    assert.match(css, /\.studio-create-foot-confirm-panel/)
    assert.match(css, /position:\s*fixed/)
    assert.doesNotMatch(
      css,
      /\.studio-create-foot-confirm-panel[\s\S]{0,200}HostModalBackdrop/,
    )
    const sheetActionsRule = css.match(/\.studio-create-sheet-actions \{[^}]+\}/)
    assert.ok(sheetActionsRule)
    assert.match(sheetActionsRule[0], /display:\s*flex/)
    assert.match(sheetActionsRule[0], /flex-wrap:\s*wrap/)
    assert.match(sheetActionsRule[0], /align-items:\s*center/)
    assert.match(sheetActionsRule[0], /justify-content:\s*center/)
    assert.doesNotMatch(
      css,
      /\.studio-create-sheet-actions > \.studio-create-im-actions:not\(:has\(\.studio-create-im-cascade\)\)[\s\S]{0,80}display:\s*contents/,
    )
    // Full command bars take their own row. The cascade exception is the
    // has-cascade class the view sets, not a :has() probe of the cascade node.
    assert.match(
      css,
      /\.studio-create-sheet-actions\s*>\s*\.studio-create-im-actions:not\(\.is-iterate-opener\):not\(\.has-cascade\)[\s\S]{0,160}flex:\s*1 0 100%/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-im-actions:not\(\.is-iterate-opener\):not\(\s*:has\(\.studio-create-im-cascade\)/,
    )
    assert.match(
      css,
      /\.studio-create-sheet-actions > \.studio-create-foot-confirm[\s\S]{0,280}flex:\s*0 0 auto/,
    )
    assert.match(
      css,
      /\.studio-create-sheet-actions > \.studio-create-foot-confirm > \.btn[\s\S]{0,280}min-width:\s*5\.5rem/,
    )
    assert.match(
      css,
      /\.studio-create-foot-confirm-actions > \.btn[\s\S]*?white-space:\s*nowrap/,
    )
    const llmAskBtn = css.match(
      /\.studio-create-foot-confirm-ask \.studio-ask-options \.btn \{[^}]+\}/,
    )
    assert.ok(llmAskBtn)
    assert.match(llmAskBtn[0], /white-space:\s*normal/)
    assert.doesNotMatch(llmAskBtn[0], /text-overflow:\s*ellipsis/)
    assert.doesNotMatch(llmAskBtn[0], /white-space:\s*nowrap/)
    assert.doesNotMatch(
      css,
      /\.studio-create-composer-reveal \.btn \{[^}]*width:\s*100%/,
    )
    assert.doesNotMatch(css, /\.studio-create-plan-confirm \{/)
    const spec = readFileSync(join(here, 'CreateSpecPanel.tsx'), 'utf8')
    const composer = readFileSync(
      join(here, '../../components/StudioComposer.tsx'),
      'utf8',
    )
    assert.match(spec, /onSelect\?:/)
    assert.match(spec, /source: 'spec'/)
    assert.match(spec, /createPlanQuoteMatches/)
    assert.doesNotMatch(spec, /selected\.label === label/)
    assert.match(spec, /spec\.outOfScope\.map/)
    assert.match(spec, /if \(readOnly \|\| !onChange\) return/)
    assert.match(composer, /data-testid="create-plan-quote"/)
    assert.match(composer, /formatCreatePlanQuoteChip/)
    assert.match(panel, /quoteable \? \(/)
    assert.doesNotMatch(panel, /void send\(/)
    assert.doesNotMatch(pin, /请在对话里/)
    assert.doesNotMatch(sheet, /内部模式/)
    assert.doesNotMatch(sheet, /讨论模式/)
    assert.doesNotMatch(sheet, /studio.createIm.workPhase/)
    assert.doesNotMatch(sheet, /workPhase/)
    assert.match(sheet, /dataCreateExecuting/)
    assert.match(pin, /resolveCreatePlanFootChrome/)
    assert.doesNotMatch(sheet, /saveStatusText/)
  })


  it('quoting a plan item opens the hidden plan-page composer', () => {
    const view = readStudioViewSource()
    const pin = readFileSync(join(here, 'CreatePlanPin.tsx'), 'utf8')
    const chapters = readFileSync(join(here, 'CreatePlanChaptersView.tsx'), 'utf8')
    assert.match(view, /onQuote=\{\(next\) =>/)
    assert.match(
      view,
      /createPage === 'plan' \|\| createPage === 'preview'[\s\S]{0,120}setCreateComposerOpen\(true\)/,
    )
    assert.match(pin, /CreatePlanChaptersView[\s\S]*onQuote=\{onQuote\}/)
    assert.match(chapters, /create-plan-chapter-line-quote/)
    assert.match(chapters, /canQuote \? \(/)
    assert.match(chapters, /quoteable && revealed/)
  })

  it('shows a quote hint and opinion placeholder after tapping a plan item', () => {
    const composer = readFileSync(
      join(here, '../../components/StudioComposer.tsx'),
      'utf8',
    )
    const css = readStudioCss()
    assert.match(composer, /data-testid="create-plan-quote-hint"/)
    assert.match(composer, /studio.createPlan.quoteHint/)
    assert.match(
      composer,
      /quote\s*\?\s*tr\('studio.createPlan.quotePlaceholder'\)/,
    )
    assert.match(composer, /placeholder=\{fieldPlaceholder\}/)
    assert.match(css, /\.studio-composer-quote-hint\s*\{/)
    assert.doesNotMatch(composer, /可以在下面/)
  })

  it('marks done plan items without strikethrough, and keeps strikethrough for skipped items', () => {
    const css = readStudioCss()
    const doneLabelRule = css.match(
      /\.studio-create-plan-item\[data-status='done'\] \.studio-create-plan-item-label,[\s\S]*?\{[^}]+\}/,
    )
    assert.ok(doneLabelRule)
    assert.doesNotMatch(doneLabelRule[0], /data-status='dropped'/)
    assert.doesNotMatch(doneLabelRule[0], /text-decoration:\s*line-through/)
    const droppedLabelRule = css.match(
      /\.studio-create-plan-item\[data-status='dropped'\] \.studio-create-plan-item-label,[\s\S]*?\{[^}]+\}/,
    )
    assert.ok(droppedLabelRule)
    assert.doesNotMatch(droppedLabelRule[0], /data-status='done'/)
    assert.match(droppedLabelRule[0], /text-decoration:\s*line-through/)
    assert.doesNotMatch(
      css,
      /\.studio-create-plan-item\[data-status='done'\][^{]*\{[^}]*text-decoration:\s*line-through/,
    )
  })
})
