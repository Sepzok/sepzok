import { readStudioAgentRunSource, readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const view = readStudioViewSource()
const run = readStudioAgentRunSource()
const sheet = readFileSync(
  join(here, '../../views/studio/StudioCreateSheet.tsx'),
  'utf8',
)
const ask = readFileSync(
  join(here, '../../views/studio/StudioAskHud.tsx'),
  'utf8',
)
const createImCommands = readFileSync(
  join(here, '../studio/createImCommands.ts'),
  'utf8',
)
const ideaBench = readFileSync(
  join(here, '../../components/CreateIdeaWorkbench.tsx'),
  'utf8',
)
const ideaDirs = readFileSync(
  join(here, '../../components/idea/IdeaDirectionDirs.tsx'),
  'utf8',
)
const board = readFileSync(join(here, './ideaDirectionBoard.ts'), 'utf8')
const css = readStudioCss()
const ideaCss = readFileSync(
  join(here, '../../styles/studio/studio-idea-bench.css'),
  'utf8',
)
const ideaPageSource = readFileSync(
  join(here, '../../light-app/pages.tsx'),
  'utf8',
)

describe('plan face reserved composer band', () => {
  it('reminds the user to pick a plan item instead of staying blank', () => {
    assert.match(
      sheet,
      /const planPickHint = page === 'plan' && hasPlan && hideComposer/,
    )
    const slotAt = sheet.indexOf("'studio-create-composer-slot")
    const slot = sheet.slice(slotAt, slotAt + 1600)
    assert.match(slot, /data-testid="create-plan-pick-hint"/)
    assert.match(slot, /tr\('studio\.createPlan\.pickToEdit'\)/)
    // The band stays readable to assistive tech only when it carries the hint.
    assert.match(slot, /aria-hidden=\{pickHintBand \? undefined : true\}/)
    assert.match(css, /\.studio-create-plan-pick-hint\s*\{[^}]*pointer-events:\s*none/)
    assert.match(sheet, /PlanLiveBar/)
    assert.match(sheet, /pickHintBand && chatBusy/)
    assert.match(sheet, /hideComposer && chatBusy && !pickHintBand/)
    assert.match(css, /\.studio-create-composer-slot\.is-plan-band/)
    const zh = readFileSync(
      join(here, '../i18n/locales/zh-CN/studio.ts'),
      'utf8',
    )
    const en = readFileSync(join(here, '../i18n/locales/en/studio.ts'), 'utf8')
    assert.match(zh, /'studio\.createPlan\.pickToEdit': '点击计划项进行修改'/)
    assert.match(en, /'studio\.createPlan\.pickToEdit': 'Tap a plan item to edit it'/)
  })
})

describe('create IM conversation layout', () => {
  it('keeps the action bar above the composer like the modify dock', () => {
    assert.match(sheet, /studio-create-sheet-foot/)
    // The scene under the sheet already shows the app name and icon, so the
    // head does not repeat them. Back, the two tabs and collapse share one row.
    assert.doesNotMatch(sheet, /AppIconBadge|studio-create-sheet-name/)
    assert.match(sheet, /resolveCreateSaveCaption/)
    assert.match(sheet, /studio-create-sheet-save-status/)
    const headRow = sheet.slice(
      sheet.indexOf('studio-create-sheet-head-row'),
      sheet.indexOf('studio-create-sheet-save-status'),
    )
    assert.ok(
      headRow.indexOf('<PageBackButton') <
        headRow.indexOf('<AgentCompanionCommandStrip placement="tabs"'),
    )
    assert.ok(
      headRow.indexOf('<AgentCompanionCommandStrip placement="tabs"') <
        headRow.indexOf('studio-create-sheet-head-actions'),
    )
    assert.doesNotMatch(sheet, /setCreatePlanName/)
    assert.doesNotMatch(sheet, /createSaveActionI18nKey/)
    const footAt = sheet.indexOf('studio-create-sheet-foot')
    const foot = sheet.slice(footAt)
    assert.ok(foot.indexOf('{actionBar}') > 0)
    assert.match(sheet, /studio-create-sheet-actions/)
    assert.match(sheet, /studio-create-sheet-actions is-empty/)
    assert.match(
      sheet,
      /studio-create-plan-foot-actions:not\(\[hidden\]\):not\(:empty\)/,
    )
    assert.match(sheet, /new MutationObserver/)
    assert.match(css, /\.studio-create-sheet-actions\.is-empty \{[^}]*display:\s*none/)
    // Chat is the base: the tabs sit in the head and the steps in the toolbar,
    // never in the foot.
    assert.doesNotMatch(foot, /AgentCompanionCommandStrip/)
    assert.match(sheet, /<AgentCompanionCommandStrip placement="tabs"/)
    assert.match(sheet, /toolbar=\{<AgentCompanionCommandStrip placement="steps"/)
    assert.ok(foot.indexOf('{actionBar}') < foot.indexOf('useStudioFootNodes(sessionHost)'))
    assert.ok(
      foot.indexOf('useStudioFootNodes(sessionHost)') <
        foot.indexOf('create-plan-foot-actions'),
    )
    // One action row sits above the composer. Nothing button-like follows the input.
    // Hidden composer keeps its measured band so the foot does not move
    // between faces.
    assert.match(sheet, /hideComposer \?\s*\(\s*bandComposerSlotHeight/)
    assert.match(sheet, /studio-create-composer-slot/)
    assert.ok(foot.indexOf('studio-create-sheet-actions') < foot.indexOf('StudioComposer'))
    assert.equal(foot.indexOf('StudioCreateProcessDock'), -1)
    const sheetBody = sheet.slice(sheet.indexOf('studio-create-sheet-body'))
    assert.match(sheetBody, /<CreateWorkStage/)
    assert.match(sheet, /showStop/)
    assert.match(sheet, /variant=\{composerVariant\}/)
    assert.match(sheet, /StudioContinueBar|continueBar/)
    assert.match(sheet, /autofixNote/)
    assert.match(sheet, /sessionUsageLine/)
    assert.match(sheet, /footAskPanel/)
    assert.match(sheet, /useStudioFootNodes\(sessionHost\)/)
    const actionsAt = foot.indexOf('studio-create-sheet-actions')
    assert.ok(actionsAt > 0)
    assert.ok(foot.indexOf('{footAskPanel}') > actionsAt)
    assert.ok(foot.indexOf('{footAskPanel}') < foot.indexOf('{actionBar}'))
    assert.equal(sheet.split('key="studio-composer"').length - 1, 2)
    assert.doesNotMatch(
      sheet,
      /<StudioComposer key="studio-composer" \{\.\.\.composerShared\} \/>/,
    )
    assert.match(view, /studio-create-im-actions/)
    assert.match(view, /resolveCreateImBar/)
    assert.match(view, /dispatchCreateImIntent/)
    assert.doesNotMatch(view, /querySelector\('\.create-guide-lucky-btn'\)/)
    assert.doesNotMatch(view, /setDraft\(idea/)
    assert.doesNotMatch(view, /setDraft\(text\)/)
    assert.doesNotMatch(view, /setDraft\(ex\.prompt\)/)
  })

  it('idea page defaults to quiet brief; workbench opens after find-ideas', () => {
    assert.match(view, /shouldShowCreateLuckyLanding/)
    assert.match(view, /shouldShowChatInspireEntry/)
    assert.match(view, /const \[ideaScopeOpen, setIdeaScopeOpen\] = useState\(false\)/)
    assert.match(view, /scopeSupplementOpen/)
    assert.match(view, /ideaScopeOpen/)
    const ideaPage = readFileSync(
      join(here, '../../light-app/pages.tsx'),
      'utf8',
    )
    const ideaWork = readFileSync(
      join(here, '../../views/studio/view/useStudioIdeaWork.tsx'),
      'utf8',
    )
    assert.doesNotMatch(view, /CreateIdeaWorkbench/)
    assert.match(ideaPage, /CreateIdeaWorkbench/)
    assert.match(ideaPage, /create-inspire-open/)
    assert.match(ideaPage, /studio-create-im-brief/)
    assert.match(ideaPage, /create-idea-brief/)
    // Blank create lands on conversation; empty lead reuses the same inspire control.
    assert.match(ideaWork, /shouldShowChatInspireEntry/)
    assert.match(ideaWork, /data-testid="create-inspire-open"/)
    assert.match(ideaWork, /openIdeaScope\(\{ preserve: true \}\)/)
    assert.match(
      sheet,
      /processHasBody \? processLog : emptyCreatePicker/,
    )
    assert.match(view, /openIdeaScope\(\{ preserve: true \}\)/)
    assert.match(css, /\.studio-create-im-inspire-btn \{[^}]*border:\s*0/)
    assert.match(
      css,
      /\.studio-create-im-inspire-btn \{[\s\S]*?box-shadow:/,
    )
    assert.match(css, /\.studio-idea-leaf-pick \{[^}]*border:\s*1px solid transparent/)
    // The card actions are glass roles: four light actions and one primary.
    assert.match(
      ideaBench,
      /className="glass-action"[\s\S]{0,80}data-testid="create-idea-spot-refresh"/,
    )
    assert.match(
      ideaBench,
      /className="glass-action"[\s\S]{0,220}onClick=\{onKeep\}/,
    )
    assert.match(
      ideaBench,
      /className="glass-primary studio-idea-spot-execute"[\s\S]{0,200}onClick=\{onExecute\}/,
    )
    // Workbench stays mounted (hidden) so scope/focus survive brief ↔ inspire.
    assert.match(ideaPage, /hidden=\{!model\.ideaScopeOpen\}/)
    assert.match(ideaPage, /create-idea-brief[\s\S]*studio-idea-bench-slot/)
    assert.doesNotMatch(ideaPage, /createPage === 'idea'\s*\?/)
    assert.match(view, /active: createPage === 'idea' && ideaScopeOpen/)
    assert.match(ideaBench, /active = true/)
    assert.match(ideaBench, /active && leavesOpen && overlay === 'none'/)
    assert.match(ideaBench, /if \(active\) return/)
    assert.match(ideaBench, /create-idea-bench/)
    assert.match(ideaBench, /create-idea-spot/)
    assert.match(ideaBench, /create-idea-leaves/)
    assert.match(ideaBench, /create-idea-more/)
    assert.match(ideaBench, /IdeaDirectionDirs/)
    assert.match(ideaBench, /l4Leaves/)
    assert.match(
      ideaBench,
      /const \[activeL3, setActiveL3\] = useState<string \| null>\(null\)/,
    )
    assert.doesNotMatch(
      ideaBench,
      /useState<string \| null>\(\(\) => \{[\s\S]*sections\[0\]\?\.l1\[0\]/,
    )
    assert.match(ideaBench, /onActiveL3=\{\(l3Id\) => \{\s*setActiveL3\(l3Id\)/)
    assert.doesNotMatch(
      ideaBench,
      /onActiveL3=\{\(l3Id\) => \{[^}]*setLeavesOpen/,
    )
    assert.doesNotMatch(
      ideaBench,
      /setActiveL3\(sections\[0\]\?\.l1\[0\]/,
    )
    assert.match(ideaDirs, /create-idea-dirs/)
    assert.match(ideaDirs, /create-idea-scope/)
    assert.match(ideaDirs, /onToggleScope/)
    assert.match(ideaDirs, /create-idea-level-back/)
    assert.match(ideaDirs, /create-idea-descendant-mark/)
    assert.match(ideaDirs, /ideaScopeHasDescendant/)
    assert.match(ideaDirs, /labels\.levelBack/)
    assert.doesNotMatch(ideaDirs, /displayIdeaBranch/)
    assert.doesNotMatch(ideaDirs, /focusAfterL2/)
    assert.doesNotMatch(ideaDirs, /studio-idea-l1-head/)
    assert.doesNotMatch(ideaBench, /create-idea-jump/)
    assert.match(ideaBench, /labels\.levelBack/)
    assert.doesNotMatch(ideaBench, /randomL1Ids/)
    assert.doesNotMatch(ideaBench, /visibleSections/)
    assert.match(ideaBench, /create-idea-leaves-expand/)
    assert.doesNotMatch(ideaBench, /studio-idea-mode-row/)
    assert.match(ideaDirs, /studio-idea-dir-head/)
    assert.match(ideaDirs, /create-idea-clear-scope/)
    assert.match(ideaDirs, /glass-crumb/)
    assert.match(ideaDirs, /glass-seg glass-seg--sm/)
    assert.match(ideaDirs, /glass-chip/)
    assert.match(ideaBench, /create-idea-spot-toggle/)
    assert.match(ideaBench, /studio-idea-chrome-btn/)
    assert.doesNotMatch(ideaBench, /studio-idea-leaves-dock/)
    assert.doesNotMatch(ideaBench, /create-idea-scope-dock/)
    assert.match(ideaBench, /studio-idea-leaves-modal/)
    assert.match(ideaBench, /ideaMixPathLines/)
    assert.doesNotMatch(
      ideaBench,
      /studio-idea-mode-btn studio-idea-leaves-toggle/,
    )
    assert.doesNotMatch(
      ideaBench,
      /create-idea-reshuffle[\s\S]*?studio-idea-mode-btn/,
    )
    assert.doesNotMatch(ideaBench, /create-idea-reshuffle/)
    assert.doesNotMatch(ideaBench, /applyRandom/)
    assert.doesNotMatch(ideaBench, /mode === 'random'/)
    assert.match(ideaBench, /toggleIdeaDirectionScopeId/)
    assert.doesNotMatch(ideaBench, /studio-idea-leaves-bar/)
    assert.match(
      ideaBench,
      /create-idea-spot-refresh[\s\S]*?disabled=\{busy \|\| loading \|\| empty\}/,
    )
    assert.match(ideaBench, /create-idea-spot-tap/)
    assert.match(ideaBench, /labels\.idle/)
    assert.doesNotMatch(view, /ideaSpotAutoRef/)
    assert.doesNotMatch(
      view,
      /ideaSpotAutoRef\.current = true[\s\S]*?runNextIdeaSpot\(\)/,
    )
    assert.doesNotMatch(css, /\.studio-idea-leaves-toggle/)
    assert.doesNotMatch(css, /\.studio-idea-leaves-dock/)
    assert.doesNotMatch(
      ideaBench,
      /leavesOpen \? \([\s\S]*studio-idea-leaves-head[\s\S]*studio-idea-leaves-panel/,
    )
    assert.doesNotMatch(ideaBench, /create-composer-reveal/)
    assert.doesNotMatch(ideaBench, /create-idea-browse/)
    assert.doesNotMatch(ideaBench, /studio-idea-leaf-primary/)
    assert.doesNotMatch(ideaBench, /create-idea-cloud/)
    assert.doesNotMatch(ideaBench, /inspireBoardCards\.map/)
    assert.doesNotMatch(ideaBench, /keeps\.map[\s\S]*keeps\.map/)
    assert.match(view, /flushScopeChoices/)
    assert.match(view, /applyScopeSnapshotWrite/)
    assert.doesNotMatch(view, /commitChoiceTurns\('category'/)
    assert.doesNotMatch(view, /commitChoiceTurns\('capability'/)
    assert.match(view, /autoSubmit/)
    assert.match(view, /studio-create-im-choice/)
    assert.match(view, /studio-create-im-cascade/)
    assert.match(view, /studio-create-im-commands/)
    assert.match(view, /isCreateImChoiceChip/)
    assert.match(view, /commandChips\.map\(renderCreateImAction\)/)
    assert.doesNotMatch(view, /extraChips/)
    assert.match(view, /categoryAskBar && !showIdeaScopeBar/)
    assert.doesNotMatch(view, /createImBarActionList\.map\(renderCreateImAction\)/)
    assert.match(view, /is-child/)
    assert.match(view, /resolveCreateImCategoryCascade/)
    assert.match(view, /createImCascadeParentLabel/)
    assert.match(view, /chrome\.createGuide\.picker\.topicsIn/)
    assert.match(view, /setIdeaScopeOpen\(true\)/)
    assert.doesNotMatch(
      view,
      /id: 'idea_back',\s*label: tr\('studio\.createIm\.ideaBack'\)/,
    )
    assert.match(view, /keep_idea/)
    assert.match(view, /keptIdeaDraftPatch/)
    assert.match(view, /open_keeps/)
    assert.match(view, /runNextIdeaSpot/)
    assert.match(view, /generateIdeaPrimaryRound/)
    assert.match(view, /resolveDirectionScopeLabels/)
    assert.doesNotMatch(view, /generateLlmPickIdea/)
    assert.doesNotMatch(view, /resolveIdeaDirectionMenu/)
    assert.doesNotMatch(view, /rollRandomFocuses/)
    assert.doesNotMatch(view, /IDEA_LLM_PICK_DEFAULT/)
    assert.doesNotMatch(view, /llmPickDirs/)
    assert.doesNotMatch(ideaBench, /create-idea-random/)
    assert.doesNotMatch(ideaBench, /create-idea-llm-pick/)
    assert.doesNotMatch(ideaBench, /emptyFocusMap\(\)/)
    assert.match(ideaBench, /onScopeChange/)
    assert.doesNotMatch(ideaBench, /create-idea-scope-dock/)
    assert.doesNotMatch(ideaBench, /defaultFocusMap\(sections\)/)
    assert.doesNotMatch(view, /defaultFocusMap\(sections\)/)
    assert.doesNotMatch(view, /displayIdeaBranch\(first/)
    assert.match(board, /emptyFocusMap/)
    assert.match(board, /function resolveFocusId/)
    assert.match(
      board,
      /export function focusAfterL2[\s\S]*?l3Id: null/,
    )
    assert.doesNotMatch(
      board,
      /function pickId\([\s\S]*?return rows\[0\]\?\.id/,
    )
    assert.doesNotMatch(board, /rollRandomFocuses/)
    assert.match(view, /replaceInspireSpotCard/)
    assert.match(ideaBench, /create-idea-spot-mix/)
    assert.match(view, /await waitAfterPaint\(\)/)
    assert.match(view, /sparkBusy,/)
    assert.match(view, /previewOnly:\s*true/)
    assert.match(view, /create-inspire-ideas/)
    assert.doesNotMatch(view, /create-inspire-preview/)
    assert.match(view, /setInspireIdeaPreview/)
    assert.match(view, /selectInspirePreview/)
    assert.match(view, /selectInspireMix/)
    assert.match(view, /clearSparkDirection/)
    assert.match(view, /clearSparkIdeas/)
    assert.match(view, /sparkDirectionPicks/)
    assert.match(view, /inspireBoardCards/)
    assert.match(view, /clearInspireSelection/)
    assert.doesNotMatch(view, /ideasLead/)
    assert.doesNotMatch(view, /keepPreview/)
    assert.doesNotMatch(view, /preview:\$\{/)
    assert.doesNotMatch(view, /inspireIdeaList/)
    assert.match(view, /scrollInspireIdeasToTop/)
    assert.match(view, /replaceInspireSpotCard/)
    assert.match(view, /prependInspireBatchCards\(/)
    assert.doesNotMatch(view, /prependInspireLuckyCard\(/)
    assert.match(view, /sparkError \? \([\s\S]{0,900}?onClick=\{runBrainstorm\}[\s\S]{0,160}?sparkRetry/)
    assert.match(view, /studio.createIm.sparkClear/)
    assert.match(view, /requireSessionActions\(pluginHost\)\.abortIdea\(\)/)
    assert.match(view, /getInspireBoardExclusions/)
    assert.match(view, /getInspireMixes/)
    // Empty random direction stays hidden until parts / sparkBusy / add-word.
    assert.match(
      view,
      /sparkBoard\.parts\.length > 0 \|\|[\s\S]{0,80}?sparkBusy[\s\S]{0,80}?sparkAddEditing/,
    )
    assert.doesNotMatch(
      view,
      /studio-create-im-spark-action[\s\S]{0,120}?onClick=\{runBrainstorm\}/,
    )
    assert.doesNotMatch(
      view,
      /resolved\.actionId === 'use_direction'[\s\S]{0,40}confirmCreatePlan/,
    )
    assert.match(view, /select_all_cats/)
    assert.match(view, /select_all_topics/)
    assert.doesNotMatch(view, /studio-create-im-cascade-head/)
    assert.doesNotMatch(view, /studio-create-im-cascade-body/)
    assert.match(view, /studio-create-im-scope-head/)
    assert.match(view, /studio-create-im-scope-tabs/)
    assert.match(view, /studio-create-im-scope-body/)
    assert.match(view, /studio-create-im-scope-tab/)
    assert.match(view, /role="tablist"/)
    assert.match(view, /studio.createIm.scopeTab.theme/)
    assert.doesNotMatch(view, /studio.createIm.scopeTab.mix/)
    assert.doesNotMatch(view, /setIdeaScopeTab\('mix'\)/)
    assert.doesNotMatch(view, /setIdeaScopeTab\('category'\)/)
    assert.match(view, /setIdeaScopeTab\('theme'\)/)
    assert.match(view, /ideaScopeTab === 'theme'/)
    assert.doesNotMatch(
      view,
      /ideaScopeTab !== 'mix'[\s\S]*?runBrainstorm\(\)/,
    )
    // Refresh is click-driven (换一批), not a mount or tab useEffect.
    assert.doesNotMatch(
      view,
      /useEffect\(\(\) => \{[\s\S]{0,240}?runBrainstorm\(\)/,
    )
    assert.doesNotMatch(view, /sparkDirectionMode/)
    assert.doesNotMatch(view, /setSparkDirectionMode/)
    assert.doesNotMatch(view, /studio-create-im-spark-direction/)
    assert.match(view, /addCustomSparkWord/)
    assert.match(view, /studio-create-im-spark-chip is-add/)
    // Batch CTA lives on the foot bar, not an in-panel spark-action button.
    assert.doesNotMatch(view, /studio-create-im-spark-action/)
    assert.doesNotMatch(view, /studio-create-im-spark-add"/)
    assert.match(view, /studio.createIm.sparkAdd/)
    assert.match(view, /studio-create-im-scope-upper/)
    assert.match(view, /studio-create-im-scope-lower/)
    assert.match(view, /studio-create-im-spark-fixed/)
    assert.match(view, /studio-create-im-spark-random/)
    assert.match(view, /studio-create-im-spark-section-title/)
    assert.match(view, /runBrainstorm\(\)/)
    assert.match(view, /studio.createIm.sparkDirection.fixed/)
    assert.match(view, /studio.createIm.sparkDirection.random/)
    assert.match(view, /studio-create-im-spark-ideas-bar/)
    assert.match(view, /studio-create-im-spark-clear/)
    assert.doesNotMatch(view, /studio-create-im-spark-form-opt/)
    assert.match(view, /sparkFormBias/)
    assert.match(view, /sparkIdeaStyle/)
    assert.match(view, /studio.createIm.medicalConfirm/)
    assert.match(view, /detectMedicalSceneIntent/)
    assert.match(view, /medicalSceneConfirmed/)
    assert.match(view, /allowMedical/)
    assert.doesNotMatch(view, /studio-create-im-spark-style/)
    {
      const fixedAt = view.indexOf('studio-create-im-spark-fixed')
      const randomAt = view.indexOf('studio-create-im-spark-random')
      const headAt = view.indexOf('className="studio-create-im-spark-head"')
      // Avoid the scroll helper's `.studio-create-im-scope-lower` string earlier in the file.
      const lowerAt = view.indexOf('className="studio-create-im-scope-lower"')
      assert.ok(
        fixedAt >= 0 &&
          randomAt > fixedAt &&
          headAt > randomAt &&
          lowerAt > headAt,
      )
      assert.match(
        view.slice(fixedAt, randomAt),
        /studio.createIm.sparkDirection.fixed/,
      )
      assert.match(
        view.slice(randomAt, lowerAt),
        /studio.createIm.sparkDirection.random/,
      )
      assert.match(view.slice(randomAt, lowerAt), /brainstormAgain|brainstormBusy/)
      assert.doesNotMatch(
        view.slice(fixedAt, lowerAt),
        /studio-create-im-spark-form/,
      )
      assert.doesNotMatch(view.slice(lowerAt), /studio-create-im-spark-form/)
      assert.doesNotMatch(view.slice(lowerAt), /studio-create-im-spark-style/)
      assert.doesNotMatch(view.slice(lowerAt), /brainstormRemix/)
      assert.match(view.slice(lowerAt), /studio-create-im-spark-ideas-bar/)
      assert.match(view.slice(lowerAt), /clearSparkIdeas/)
    }
    assert.match(view, />\s*\+\s*</)
    assert.match(view, /createComposerMode === 'notes'/)
    assert.match(view, /createPageShowsComposer/)
    assert.match(view, /onRevealComposer/)
    assert.match(view, /start_create/)
    assert.match(view, /resolveCreateImFootCommands\(/)
    assert.match(view, /push_ideas/)
    assert.match(view, /chrome.createGuide.brief.start/)
    assert.doesNotMatch(view, /themeStartSeed/)
    assert.match(view, /listAdoptableIdeaCards/)
    assert.match(view, /themeStartMixIdeaSeed/)
    assert.match(view, /consumeShareBrainstorm/)
    assert.match(view, /brainstormImageDataUrls/)
    assert.match(view, /images,/)
    assert.match(
      view,
      /requireSessionActions\(pluginHost\)\.startIdea\(seed,[\s\S]*?\{\s*autoMake: true,\s*adoptSeed: true,\s*\}\)/,
    )
    assert.match(view, /setCreatePage\('process'\)/)
    assert.match(view, /isCreateImCommandEnabled\(/)
    assert.match(
      view,
      /!chosen\.length &&\s*sparkMixSaltRef\.current === 0 &&\s*board\.mixes\.length/,
    )
    assert.match(view, /studio-create-im-spark-mixes/)
    assert.match(view, /studio-create-im-spark-parts/)
    assert.doesNotMatch(view, /has-mixes/)
    assert.match(view, /studio.createIm.brainstormMixes/)
    assert.match(view, /mixIdeaCardParts/)
    assert.match(view, /fetchMixIdeasWithRefill/)
    assert.match(view, /studio-create-im-spark-mix-card/)
    assert.match(view, /studio-create-im-spark-mix-title/)
    assert.match(view, /studio-create-im-spark-mix-body/)
    assert.match(view, /row\.mix/)
    assert.match(view, /row\.idea/)
    assert.doesNotMatch(view, /凑在一起的轻应用/)
    assert.doesNotMatch(view, /puts \$\{list\} together/)
    assert.doesNotMatch(
      view,
      /postMixIdeaMessages\(mixes\) > 0\) foldIdeaPanel\(\)/,
    )
    assert.doesNotMatch(view, /postMixIdeaMessages/)
    assert.doesNotMatch(view, /foldIdeaPanel/)
    assert.match(view, /sparkPicks: createDraftRef\.current\.sparkPicks/)
    assert.match(run, /sparkDirectionPicks\(/)
    assert.match(run, /sparkPicks: draft\?\.sparkPicks/)
    assert.match(run, /getInspireMixes/)
    assert.match(view, /studio.createIm.scopeTab.capabilities/)
    assert.match(view, /studio.createIm.scopeTab.prefs/)
    assert.match(view, /studio.createIm.scopeTabs/)
    assert.match(view, /generateIdeaPrimaryRound/)
    assert.doesNotMatch(view, /generateLlmPickIdea/)
    assert.doesNotMatch(view, /resolveIdeaDirectionMenu/)
    assert.doesNotMatch(view, /generateBrainstormMixIdea/)
    assert.match(view, /studio-create-im-spark/)
    assert.match(view, /toggleSparkPick/)
    assert.match(view, /capgroup:\$\{block\.id\}/)
    assert.match(view, /prefdim:\$\{def\.id\}/)
    assert.match(view, /ideaScopeCapGroupChips/)
    assert.match(view, /ideaScopeOpenGroup/)
    assert.match(view, /ideaScopePrefDimChips/)
    assert.match(view, /pick_cap_group/)
    assert.match(view, /pick_pref_dim/)
    assert.doesNotMatch(view, /selectedCategoryIds\.length\s*\?\s*` \$\{/)
    assert.doesNotMatch(view, /selectedCapabilityIds\.length\s*\?\s*` \$\{/)
    assert.doesNotMatch(view, /ideaScopeGroupBlocks\.map\(\(\{ id, title, lanes \}\)/)
    assert.match(view, /id: `combo:\$\{combo\.id\}`/)
    assert.match(view, /is-bundle/)
    assert.match(view, /ideaComboRowCapabilities/)
    assert.match(view, /ideaCombosForLane/)
    assert.match(view, /ideaComboLanes/)
    assert.match(view, /ideaCapabilityLanesForGroup/)
    assert.match(view, /ideaScopeGroupBlocks/)
    assert.match(view, /studio-create-im-group/)
    assert.doesNotMatch(
      view,
      /<p className="studio-create-im-group-title">/,
    )
    assert.match(view, /studio-create-im-lane/)
    assert.match(view, /studio.createIm.capabilityLane/)
    assert.match(view, /studio.createIm.capabilityGroup.combo/)
    assert.match(view, /data-lane=\{lane\}/)
    assert.match(view, /data-group=\{ideaScopeOpenGroup\.id\}/)
    assert.match(view, /localeTag === 'en' \? ', ' : '，'/)
    assert.match(view, /id: `cap:\$\{cap\.id\}`/)
    assert.match(view, /ideaCapabilitiesForGroup/)
    assert.match(view, /className="studio-create-im-lane is-child"/)
    assert.doesNotMatch(view, /ideaScopeLaneBlocks/)
    assert.doesNotMatch(view, /IDEA_CAPABILITY_LANES\.map/)
    assert.doesNotMatch(view, /capabilityGroup\.speech/)
    assert.doesNotMatch(view, /capabilityGroup\.capture/)
    assert.doesNotMatch(view, /capabilityGroup\.recognize/)
    assert.doesNotMatch(view, /capabilityGroup\.more/)
    assert.doesNotMatch(view, /ideaScopeComboChips/)
    assert.doesNotMatch(view, /lane: 'both'/)
    assert.match(view, /const showChoicePanel =\s*showIdeaScopeBar \|\|/)
    assert.doesNotMatch(view, /常见配套/)
    assert.doesNotMatch(view, /单项/)
    assert.doesNotMatch(view, /select_all_caps/)
    assert.doesNotMatch(view, /settings\.hostPlugin/)
    assert.doesNotMatch(view, /comboIds/)
    const collapseAt = view.indexOf('const applyIdeaScopeCollapse')
    const collapseEnd = view.indexOf('return { applyIdeaScopeCollapse }', collapseAt)
    assert.ok(collapseAt > 0 && collapseEnd > collapseAt)
    assert.doesNotMatch(view.slice(collapseAt, collapseEnd), /capabilityIds/)
    const headAt = view.indexOf('studio-create-im-scope-head')
    const tabsAt = view.indexOf('studio-create-im-scope-tabs')
    const multiAt = view.indexOf('className="studio-create-im-multi"')
    const bodyAt = view.indexOf('studio-create-im-scope-body')
    const cascadeAt = view.indexOf('studio-create-im-cascade')
    assert.ok(cascadeAt > 0 && headAt > cascadeAt)
    const picksAt = view.indexOf('studio-create-im-scope-picks')
    assert.ok(tabsAt > headAt && multiAt > tabsAt && bodyAt > multiAt)
    assert.ok(picksAt > cascadeAt && headAt > picksAt && bodyAt > headAt)
    assert.match(view, /studio-create-im-scope-pick-parent/)
    assert.match(view, /ideaScopePrefCatalog/)
    assert.match(view, /ideaScopePrefOptions/)
    assert.match(view, /pick\.parentLabel/)
    assert.match(view, /ideaScopePickGroups/)
    assert.match(view, /jumpIdeaScopePick/)
    assert.match(view, /clearIdeaScopePick/)
    assert.match(view, /studio-create-im-scope-pick-go/)
    assert.match(view, /studio-create-im-scope-pick-clear/)
    assert.doesNotMatch(view, /还没选/)
    assert.doesNotMatch(view, /已选/)
    assert.match(view, /studio-create-im-multi/)
    assert.match(view, /aria-pressed=\{ideaScopeMulti\}/)
    assert.match(
      view,
      /ideaScopeTab === 'theme'[\s\S]*ideaScopeTab === 'capability'[\s\S]*ideaScopeTab === 'actions' \? \(/,
    )
    assert.match(view, /studio.createIm.scopeTab.actions/)
    assert.match(view, /ideaScopeTab === 'actions'/)
    assert.match(
      view,
      /ideaScopeTab === 'actions'[\s\S]*cap:\$\{PROVIDE_ACTIONS_ID\}/,
    )
    assert.doesNotMatch(view, /studio-create-im-multi-row/)
    assert.doesNotMatch(view, /settings-switch/)
    assert.match(view, /ideaScopeMulti/)
    assert.match(view, /useState\(false\)/)
    assert.match(view, /const \[ideaScopeMulti, setIdeaScopeMulti\] = useState\(false\)/)
    assert.match(view, /applyScopePick/)
    assert.match(view, /if \(ideaScopeOpen && ideaScopeMulti\)/)
    assert.match(
      view,
      /if \(ideaScopeOpen && ideaScopeMulti && selectedCategoryIds\.length\)/,
    )
    assert.match(view, /createStageShowsIterateScope\(/)
    assert.match(view, /studio.createIm.iterateScope/)
    assert.match(
      view,
      /shouldShowCreateImActionBar\(\{[\s\S]*?busy: createImWorking/,
    )
    assert.match(view, /is-iterate-opener/)
    assert.match(view, /const showIdeaScopeBar = ideaScopeOpen \|\| scopeSupplementOpen/)
    assert.doesNotMatch(view, /showIdeaScopeBar = ideaScopeOpen \|\| iterateScope/)
    assert.match(view, /resolveCreateImFootCommands\(/)
    assert.match(view, /resolveCreateImCommandSurface\(/)
    assert.match(view, /createImSurfaceShowsScopeChips\(/)
    assert.doesNotMatch(view, /ideaPanelCommands/)
    assert.doesNotMatch(view, /iterateFootCommands/)
    assert.doesNotMatch(createImCommands, /'open_input'/)
    assert.doesNotMatch(createImCommands, /'cancel_input'/)
    assert.match(createImCommands, /'iterate_confirm'/)
    assert.match(createImCommands, /case 'iterate_foot':[\s\S]*?return \[\]/)
    assert.match(view, /studio.createIm.cancelInput/)
    assert.doesNotMatch(view, /iterateScope\s*\?\s*\[iterateScopeOpener\]/)
    assert.doesNotMatch(view, /iterateScope \? \[\] : ideaScopeCommands/)
    assert.match(view, /if \(iterateScopeRef\.current\) \{[\s\S]*?return/)
    assert.doesNotMatch(view, /toggleSelectedId\(/)
    assert.match(view, /shouldCloseIdeaScopeAfterIdea\(/)
    assert.match(view, /wasIdeaBusy/)
    assert.match(view, /ideaBusyPrevRef/)
    assert.doesNotMatch(
      view,
      /if \(!hasIdeaCard \|\| !ideaScopeOpen \|\| ideaBusy\)/,
    )
    assert.match(view, /createPageShowsComposer/)
    assert.doesNotMatch(view, /hideComposer=\{false\}/)
    assert.doesNotMatch(
      view,
      /createPage === 'idea' && !iterateScope\s*\?\s*true/,
    )
    assert.doesNotMatch(view, /createSurfaceShowsComposer/)
    assert.match(view, /studio.createIm.extraNotes/)
    assert.match(view, /createComposerOpen/)
    assert.match(view, /createComposerMode/)
    assert.doesNotMatch(view, /ideaExtraOpen/)
    assert.doesNotMatch(view, /className="studio-create-im-notes"/)
    assert.match(view, /createPage === 'preview'/)
    // Idea is an inline peer face of the sheet, same form as plan.
    assert.match(sheet, /hidden=\{page !== 'idea'\}/)
    assert.match(sheet, /hidden=\{page !== 'plan' && !keepPlanFoot\}/)
    assert.match(view, /notesOpen: createComposerOpen/)
    assert.match(ideaPage, /<CreateIdeaWorkbench \{\.\.\.model\.bench\} \/>/)
    assert.match(view, /!iterateScope/)
    assert.doesNotMatch(view, /actionId === 'idea_back'/)
    assert.match(view, /if \(luckyTap === 'open'\) \{[\s\S]*?openIdeaScope\(\)/)
    assert.match(view, /openIdeaScope\(\{ preserve: true \}\)/)
    assert.match(view, /collapseIdeaScopeMulti\(\)/)
    assert.match(view, /applyCapabilityScopePick\(/)
    assert.match(view, /actionId === 'idea_scope'/)
    const applyPageAt = view.indexOf('const applyCreatePage = ')
    assert.ok(applyPageAt > 0)
    const applyPageEnd = view.indexOf('const leaveCreatePreview', applyPageAt)
    assert.ok(applyPageEnd > applyPageAt)
    const applyPage = view.slice(applyPageAt, applyPageEnd)
    assert.doesNotMatch(applyPage, /openIdeaScope/)
    assert.match(applyPage, /id !== 'idea'/)
    assert.match(applyPage, /setScopeSupplementOpen\(false\)/)
    assert.match(applyPage, /ideaScopeOpenRef\.current/)
    // Switching to process must leave notes mode so send posts instead of no-op.
    assert.match(applyPage, /setCreateComposerMode\('chat'\)/)
    assert.match(applyPage, /if \(id !== 'process'\) \{\s*setCreateComposerOpen\(false\)/)
    assert.doesNotMatch(
      applyPage,
      /if \(id !== 'process'\) \{\s*setCreateComposerOpen\(false\)\s*setCreateComposerMode\('chat'\)/,
    )
    assert.match(applyPage, /if \(id !== 'idea'\) \{\s*setIdeaBenchOverlay\('none'\)/)
    const preserveAt = view.indexOf('openIdeaScope({ preserve: true })')
    const preserveEnd = view.indexOf('if (shouldCloseIdeaScopeOnIntent', preserveAt)
    assert.ok(preserveAt > 0 && preserveEnd > preserveAt)
    assert.doesNotMatch(
      view.slice(preserveAt, preserveEnd),
      /applyIdeaScopeCollapse\(/,
    )
    const ideaBarAt = view.indexOf('showIdeaScopeBar')
    const progressBarAt = view.indexOf('shouldShowCreateImActionBar({')
    assert.ok(progressBarAt > ideaBarAt)
    assert.doesNotMatch(
      view.slice(ideaBarAt, progressBarAt),
      /renderCreateImAction\(categoryOther\)/,
    )
    assert.doesNotMatch(view.slice(ideaBarAt, progressBarAt), /任意/)
    assert.doesNotMatch(view, /shouldSeedCreateCategoryAsk\(/)
    assert.doesNotMatch(view, /studio\.createIm\.askCategory/)
    assert.doesNotMatch(view, /createImResult\('category'/)
    assert.doesNotMatch(view, /studio\.createIm\.askTopic/)
    assert.doesNotMatch(view, /categoryAskDetail\('topic'/)
    assert.doesNotMatch(view, /tr\('chrome\.createGuide\.picker\.topics'\)/)
    assert.doesNotMatch(view, /CreateGuideExamplePicker/)
    assert.doesNotMatch(view, /create-guide-picker/)
    assert.doesNotMatch(view, /prefsDialogOpen/)
    assert.doesNotMatch(view, /ChoiceReplyField/)
    assert.doesNotMatch(view, /DimensionRow/)
  })

  it('does not require selecting a brief bubble to show start making', () => {
    assert.match(view, /resolveCreateImBar\(/)
    assert.match(view, /start_making/)
    assert.doesNotMatch(view, /isCreateImActionTarget\(selectedCreateMsg/)
    assert.match(view, /chrome\.createGuide\.brief\.start/)
  })

  it('keeps host custom reply off the agent ask chips', () => {
    assert.match(ask, /purpose === 'choice' \|\| ask\.purpose === 'plan'/)
    assert.match(ask, /ChoiceReplyField/)
    assert.doesNotMatch(ask, /onAnswerAsk\(tr\('studio\.ask\.custom'\)/)
  })

  it('does not classify typed create-im text with a sidecar intent model', () => {
    const intent = readFileSync(
      join(here, '../studio/createImIntent.ts'),
      'utf8',
    )
    const view = readStudioViewSource()
    const layout = readFileSync(join(here, '../studio/createLayout.ts'), 'utf8')
    assert.doesNotMatch(intent, /sidecarClassifyEnum/)
    assert.doesNotMatch(intent, /chatCompletions/)
    assert.doesNotMatch(view, /requestCreateIdea/)
    assert.doesNotMatch(layout, /sidecarClassifyEnum/)
  })

  it('drops harness picker and page-studio wording from the create sheet', () => {
    assert.doesNotMatch(sheet, /StudioHarnessPackPicker/)
    assert.doesNotMatch(sheet, /persistHarnessViaChain/)
    assert.doesNotMatch(sheet, /做一页/)
    assert.doesNotMatch(sheet, /跟默认/)
  })

  it('keeps create commands in a reserved dock, not the classification chip panel', () => {
    const css = readStudioCss()
    const cascade = css.match(
      /\.studio-create-im-cascade \{[^}]+\}/,
    )
    const scopeHead = css.match(
      /\.studio-create-im-scope-head \{[^}]+\}/,
    )
    const scopeTabs = css.match(
      /\.studio-create-im-scope-tabs \{[^}]+\}/,
    )
    const cascadeMulti = css.match(
      /\.studio-create-im-multi \{[^}]+\}/,
    )
    const commands = css.match(
      /\.studio-create-im-commands \{[^}]+\}/,
    )
    assert.ok(cascade)
    assert.ok(scopeHead)
    assert.ok(scopeTabs)
    assert.ok(cascadeMulti)
    assert.ok(commands)
    assert.match(cascade[0], /background:\s*var\(--glass-card-bg\)/)
    assert.match(cascade[0], /max-height:\s*min\(36vh,\s*18rem\)/)
    assert.match(cascade[0], /overflow:\s*auto/)
    assert.doesNotMatch(cascade[0], /position:\s*relative/)
    assert.match(
      css,
      /\.studio-create-im-cascade\.has-scope-tabs \{[^}]*overflow:\s*hidden/,
    )
    assert.match(
      css,
      /\.studio-create-im-cascade\.has-scope-tabs \{[^}]*max-height:\s*min\(58vh,\s*30rem\)/,
    )
    assert.match(view, /has-scope-tabs/)
    assert.match(view, /studio-create-im-scope-body has-lower/)
    assert.match(view, /has-cascade/)
    assert.match(ask, /studio-ask-hud has-table/)
    assert.match(
      css,
      /\.studio-ask-hud\.has-table \{[^}]*max-height:\s*min\(42vh,\s*340px\)/,
    )
    assert.match(
      css,
      /\.studio-simple-chat-list\.has-picker \{[^}]*max-height:\s*min\(56vh,\s*420px\)/,
    )
    assert.match(
      css,
      /\.studio-simple-chat-list\.has-picker \{[^}]*flex-direction:\s*column/,
    )
    assert.match(
      css,
      /\.studio-simple-chat-list\.has-picker > \.create-guide-picker \{[^}]*flex:\s*1 1 auto/,
    )
    const simpleChat = readFileSync(
      join(here, '../../views/studio/StudioSimpleChat.tsx'),
      'utf8',
    )
    assert.match(simpleChat, /querySelector\('\.create-guide-picker'\)/)
    assert.match(simpleChat, /studio-simple-chat-list has-picker/)
    assert.match(
      css,
      /\.studio-create-im-scope-picks \{[^}]*flex-wrap:\s*wrap/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-im-scope-picks \{[^}]*overflow-x:\s*auto/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-im-scope-picks \{[^}]*flex-wrap:\s*nowrap/,
    )
    assert.match(css, /\.studio-create-im-scope-pick-parent,/)
    assert.match(css, /\.studio-create-im-scope-pick-go,/)
    assert.match(
      css,
      /\.studio-create-im-scope-pick-go,\s*\.studio-create-im-scope-pick-clear \{[^}]*appearance:\s*none/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-im-scope-pick \{[^}]*--color-accent/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-im-scope-pick \{[^}]*border-radius:\s*999px/,
    )
    assert.match(
      css,
      /\.studio-create-im-scope-body \{[^}]*overflow:\s*auto/,
    )
    assert.match(scopeHead[0], /display:\s*flex/)
    assert.match(scopeTabs[0], /flex:\s*1 1 auto/)
    assert.match(scopeTabs[0], /min-width:\s*0/)
    assert.match(scopeTabs[0], /repeat\(4,\s*minmax\(0,\s*1fr\)\)/)
    const bundle = css.match(
      /\.studio-create-im-actions \.btn\.is-bundle \{[^}]+\}/,
    )
    const pressed = css.match(
      /\.studio-create-im-actions \.btn\[aria-pressed='true'\] \{[^}]+\}/,
    )
    assert.ok(bundle)
    assert.ok(pressed)
    assert.match(bundle[0], /font-weight:\s*700/)
    assert.doesNotMatch(bundle[0], /background:/)
    assert.doesNotMatch(bundle[0], /border-color:/)
    assert.doesNotMatch(bundle[0], /color-mix/)
    assert.match(pressed[0], /border-color:\s*var\(--color-accent\)/)
    assert.match(pressed[0], /background:\s*color-mix/)
    const group = css.match(/\.studio-create-im-group \{[^}]+\}/)
    const groupTitle = css.match(/\.studio-create-im-group-title \{[^}]+\}/)
    const lane = css.match(/\.studio-create-im-lane \{[^}]+\}/)
    const laneTitle = css.match(/\.studio-create-im-lane-title \{[^}]+\}/)
    assert.ok(group)
    assert.ok(groupTitle)
    assert.ok(lane)
    assert.ok(laneTitle)
    assert.match(group[0], /display:\s*grid/)
    assert.doesNotMatch(group[0], /background:/)
    assert.match(groupTitle[0], /font-weight:\s*700/)
    assert.match(lane[0], /display:\s*grid/)
    assert.doesNotMatch(lane[0], /background:/)
    assert.match(laneTitle[0], /font-weight:\s*650/)
    assert.match(laneTitle[0], /color:\s*var\(--glass-ink-muted\)/)
    assert.match(css, /\.studio-create-im-lane\.is-child/)
    assert.doesNotMatch(css, /\.studio-create-im-lane \+ \.studio-create-im-lane/)
    assert.doesNotMatch(css, /\.btn\[data-lane='network'\][^{]*\{[^}]*background:/)
    assert.doesNotMatch(css, /studio-create-im-cascade-head/)
    assert.doesNotMatch(css, /studio-create-im-cascade-body/)
    assert.doesNotMatch(css, /studio-create-im-multi-row/)
    assert.doesNotMatch(css, /padding-right:\s*8rem/)
    assert.doesNotMatch(cascadeMulti[0], /position:\s*absolute/)
    assert.match(cascadeMulti[0], /white-space:\s*nowrap/)
    assert.match(cascadeMulti[0], /min-height:\s*44px/)
    assert.doesNotMatch(css, /\.studio-create-im-multi \.settings-switch/)
    assert.match(commands[0], /min-height:\s*var\(--touch\)/)
    assert.doesNotMatch(commands[0], /background:\s*var\(--color-bg-elevated\)/)
    assert.match(
      css,
      /\.studio-create-im-commands\.is-iterate-opener > \.btn \{[\s\S]*?flex:\s*1 1 0/,
    )
    assert.match(
      css,
      /\.studio-create-foot-confirm-actions > \.btn[\s\S]*?white-space:\s*nowrap/,
    )
    assert.match(
      css,
      /\.studio-create-foot-confirm-ask \.studio-ask-options \.btn[\s\S]*?white-space:\s*normal/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-composer-reveal \.btn \{[^}]*width:\s*100%/,
    )
    assert.match(
      css,
      /\.studio-create-im-actions\.has-cascade \.studio-create-im-commands \{[^}]*padding-top:\s*8px/,
    )
    assert.match(
      css,
      /\.studio-create-im-actions \.btn \{[^}]*min-height:\s*var\(--touch\)/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-im-cascade \.studio-create-im-choice \.btn \{[^}]*min-height:\s*36px/,
    )
    assert.match(css, /@keyframes studio-spark-in/)
    assert.match(css, /prefers-reduced-motion: reduce/)
    assert.match(css, /\.studio-create-im-spark-chip\.is-on/)
    assert.match(css, /\.studio-create-im-spark-form-opt/)
    assert.match(css, /\.studio-create-im-spark-fixed/)
    assert.match(css, /\.studio-create-im-spark-random/)
    assert.match(css, /\.studio-create-im-spark-section-title/)
    assert.doesNotMatch(css, /\.studio-create-im-spark-direction-opt/)
    assert.match(css, /\.studio-create-im-scope-upper/)
    assert.match(css, /\.studio-create-im-scope-lower/)
    assert.match(css, /\.studio-create-im-spark-ideas-bar/)
    assert.match(
      css,
      /\.studio-create-im-choice-title \{[\s\S]*?flex:\s*0 0 auto/,
    )
    assert.match(
      css,
      /\.studio-create-im-choice > \.studio-create-im-choice-title \{[\s\S]*?flex:\s*0 0 100%/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-mix-card \{[\s\S]*?display:\s*grid/,
    )
    assert.match(css, /\.studio-create-im-spark-mix-title/)
    assert.match(css, /\.studio-create-im-spark-mix-body/)
    assert.match(
      css,
      /\.studio-create-im-scope-upper \{[\s\S]*?flex:\s*1 1 48%/,
    )
    assert.match(
      css,
      /\.studio-create-im-scope-lower \{[\s\S]*?min-height:\s*9rem/,
    )
    assert.match(
      css,
      /\.studio-create-im-scope-body\.has-lower \{[\s\S]*?align-items:\s*stretch/,
    )
    assert.match(
      css,
      /\.studio-create-peer-page\.is-idea-page[\s\S]*?\.studio-create-im-scope-body\.has-lower \{[\s\S]*?align-items:\s*stretch/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-toolbar-start \{[\s\S]*?flex:\s*1 1 auto/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-form \{[\s\S]*?margin-left:\s*auto/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-head,\s*\.studio-create-im-spark-ideas-bar \{[\s\S]*?width:\s*100%/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-head,\s*\.studio-create-im-spark-ideas-bar \{[\s\S]*?justify-content:\s*space-between/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark \{[\s\S]*?width:\s*100%/,
    )
    assert.match(
      css,
      /\.studio-create-im-scope-upper \{[\s\S]*?width:\s*100%/,
    )
    assert.match(
      css,
      /\.studio-create-im-scope-lower \{[\s\S]*?width:\s*100%/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-toolbar-start \.studio-create-im-choice-title[\s\S]*?\{[\s\S]*?width:\s*auto/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-ideas-bar \.studio-create-im-choice-title[\s\S]*?\{[\s\S]*?width:\s*auto/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-clear[\s\S]*?\{[\s\S]*?flex-shrink:\s*0/,
    )
    assert.match(
      css,
      /\.studio-create-im-spark-ideas-bar \.studio-create-im-spark-clear[\s\S]*?\{[\s\S]*?margin-inline-start:\s*auto/,
    )
    assert.doesNotMatch(css, /\.studio-create-im-spark\.has-mixes/)
    assert.match(
      css,
      /\.studio-create-im-spark-pane \{[\s\S]*?overflow:\s*auto/,
    )
    assert.match(
      css,
      /\.studio-create-peer-page\.is-idea-page \.studio-create-idea-floor \{[\s\S]*?overflow:\s*hidden/,
    )
    assert.match(ideaPageSource, /className="studio-idea-bench-slot"/)
    assert.match(
      css,
      /\.studio-idea-bench-slot \{[\s\S]*?flex:\s*1 1 0%[\s\S]*?min-height:\s*0[\s\S]*?overflow:\s*hidden[\s\S]*?display:\s*flex/,
    )
    assert.match(
      css,
      /\.studio-idea-bench-slot\[hidden\] \{[\s\S]*?display:\s*none/,
    )
    assert.match(
      css,
      /\.studio-create-peer-page\.is-plan-page \.studio-create-plan-floor \{[\s\S]*?overflow:\s*hidden/,
    )
    assert.match(
      css,
      /\.studio-idea-bench \{[\s\S]*?overflow:\s*hidden/,
    )
    // Categories scroll in the space left over; the card is its own row.
    assert.match(
      css,
      /\.studio-idea-dirs \{[\s\S]*?flex:\s*1 1 0%[\s\S]*?min-height:\s*0[\s\S]*?overflow-y:\s*auto/,
    )
    assert.match(
      css,
      /\.studio-idea-tiles \{[\s\S]*?flex:\s*1 1 0%[\s\S]*?flex-wrap:\s*wrap[\s\S]*?overflow-y:\s*auto[\s\S]*?touch-action:\s*pan-y/,
    )
    assert.match(
      css,
      /\.studio-idea-spot \{[^}]*flex:\s*0 0 auto/,
    )
    assert.doesNotMatch(
      ideaCss,
      /\.studio-idea-spot(\.is-float)? \{[^}]*position:\s*(absolute|fixed)/,
      'the idea card must not float over the categories',
    )
    assert.doesNotMatch(ideaCss, /position:\s*sticky/)
    assert.match(
      css,
      /\.studio-create-peer-page\.is-idea-page \.studio-create-im-cascade \{[\s\S]*?flex:\s*1 1 0%[\s\S]*?overflow:\s*auto[\s\S]*?touch-action:\s*pan-x pan-y/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-create-peer-page\.is-idea-page \.studio-create-im-cascade \{[^}]*height:\s*auto/,
    )
    assert.match(
      css,
      /\.studio-idea-leaves-modal \.modal-body \{[\s\S]*?overflow:\s*auto[\s\S]*?touch-action:\s*pan-y/,
    )
    assert.match(css, /\.studio-idea-spot\.is-collapsed \{/)
    assert.match(
      css,
      /\.studio-idea-descendant-mark \{[\s\S]*?border-radius:\s*50%/,
    )
    assert.match(css, /\.studio-idea-bench \{[\s\S]*?padding:\s*0 var\(--glass-sheet-pad-x/)
    assert.match(
      css,
      /\.studio-idea-more-menu \{[\s\S]*?bottom:\s*70px;[\s\S]*?max-height:\s*calc\(100% - 76px\);[\s\S]*?overflow-y:\s*auto[\s\S]*?background-color:\s*rgb\(var\(--glass-tint-rgb\)\)/,
    )
    assert.match(
      css,
      /\.studio-idea-spot-actions \.glass-action \{[^}]*flex:\s*0 1 var\(--glass-action-width\)/,
    )
    assert.doesNotMatch(css, /\.studio-idea-l1-head/)
    assert.doesNotMatch(css, /\.studio-idea-l2-tab/)
    assert.doesNotMatch(css, /studio-idea-l1-head:not\(:has/)
    assert.match(css, /\.studio-idea-leaf-l3 \{/)
    assert.match(ideaBench, /leafParentLabel/)
    assert.match(ideaBench, /create-idea-leaf-l3/)
    assert.match(ideaBench, /studio-idea-leaf-word/)
    assert.match(
      css,
      /\.studio-create-im-cascade\.is-kit \.studio-create-im-scope-tabs \{[\s\S]*?repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
    )
    assert.doesNotMatch(css, /\.studio-create-drawer\.is-idea-page/)
    assert.match(
      css,
      /\.studio-create-idea-floor \{[\s\S]*?height:\s*100%/,
    )
    const ideaPageFn = ideaPageSource.slice(
      ideaPageSource.indexOf('function LightAppIdeaPage'),
      ideaPageSource.indexOf('function LightAppPlanPage'),
    )
    assert.match(ideaPageFn, /className="studio-create-idea-floor"/)
    assert.doesNotMatch(
      ideaPageFn,
      /studio-create-plan-floor/,
      'idea face must not use the plan floor box (its padding leaves the direction list content-sized)',
    )
    assert.match(
      css,
      /\.studio-create-peer-page\.is-idea-page \{[^}]*height:\s*100%[^}]*overflow:\s*hidden/,
    )
    assert.match(
      css,
      /\.studio-create-peer-page\.is-idea-page \.studio-idea-bench-slot \{[^}]*height:\s*100%/,
    )
    assert.match(
      css,
      /\.studio-create-sheet\.is-plan-floor \.studio-create-sheet-body \{[^}]*flex:\s*1 1 0%/,
    )
    assert.doesNotMatch(css, /is-idea-return/)
    assert.doesNotMatch(sheet, /ideaPickHint/)
    assert.match(
      css,
      /\.studio-create-im-spark \{[\s\S]*?flex:\s*1 1 auto/,
    )
    assert.match(view, /host-action-bar studio-create-im-commands/)
    assert.match(
      view,
      /host-action-bar studio-create-im-commands is-iterate-opener/,
    )
    assert.match(
      view,
      /studio-create-im-commands'[\s\S]*?\{commandChips\.map\(renderCreateImAction\)\}/,
    )
  })
})
