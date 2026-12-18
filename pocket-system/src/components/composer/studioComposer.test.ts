import { readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

function plusSheetCss(css: string): string {
  const start = css.indexOf('.studio-plus-layer {')
  const end = css.indexOf('\n.studio-side-rail {')
  assert.ok(start >= 0 && end > start)
  return css.slice(start, end)
}

describe('Studio composer chrome', () => {
  it('grows the text field with wrapped content, then scrolls at the cap', () => {
    const voice = readFileSync(join(here, '../VoiceFirstComposer.tsx'), 'utf8')
    const fit = readFileSync(join(here, './fitTextareaToContent.ts'), 'utf8')
    const css = readStudioCss()
    assert.match(voice, /fitTextareaToContent/)
    assert.match(voice, /observeTextareaFitWidth/)
    assert.match(voice, /onInput=\{\(e\) => \{/)
    assert.match(voice, /fitTextareaToContent\(e\.currentTarget\)/)
    assert.match(fit, /el\.style\.height = 'auto'/)
    assert.match(css, /max-height: min\(9\.5rem, 36vh\)/)
    assert.match(css, /overflow-y: auto/)
  })

  it('uses icon toggles instead of labeled voice/keyboard buttons', () => {
    const voice = readFileSync(join(here, '../VoiceFirstComposer.tsx'), 'utf8')
    assert.match(voice, /ComposerMicIcon/)
    assert.match(voice, /ComposerKeyboardIcon/)
    assert.match(voice, /voice-first-composer-toggle/)
    assert.doesNotMatch(voice, /voice-first-composer-mic/)
    assert.doesNotMatch(voice, />\{label\('voice'\)\}</)
    assert.doesNotMatch(voice, />\{label\('keyboard'\)\}</)
    assert.match(voice, /if \(!voiceAvailable\) \{/)
    assert.match(voice, /onOpenSpeechSettings/)
    assert.doesNotMatch(voice, /voiceAvailable \? \(/)
  })

  it('keeps the text field mounted and starts voice from a field hold', () => {
    const voice = readFileSync(join(here, '../VoiceFirstComposer.tsx'), 'utf8')
    const logic = readFileSync(
      join(here, '../../lib/speech/voiceComposer.ts'),
      'utf8',
    )
    assert.match(voice, /onPointerDown=\{onFieldPointerDown\}/)
    assert.match(voice, /fieldHoldVoiceAllowed/)
    assert.match(voice, /beginFieldHold/)
    assert.match(voice, /resolveFieldNativeMenu\('tap'\)/)
    assert.match(voice, /resolveFieldNativeMenu\('blur'\)/)
    assert.match(voice, /if \(canFieldHold\) e\.preventDefault\(\)/)
    assert.doesNotMatch(voice, /if \(voiceAvailable\) e\.preventDefault\(\)/)
    assert.match(voice, /!showVoice && !canFieldHold \? 'is-native-menu'/)
    assert.match(voice, /if \(showVoice\) onModeChange\(modeAfterTranscript/)
    assert.match(logic, /export const FIELD_HOLD_MS = 380/)
    assert.match(logic, /export function resolveFieldHoldVoicePhase/)
    assert.match(logic, /export function resolveFieldNativeMenu/)
    assert.match(logic, /export function resolveFieldPlaceholder/)
    assert.match(voice, /resolveFieldPlaceholder\(/)
    assert.match(voice, /typedPlaceholder: label\('placeholderTyped'\)/)
    assert.match(voice, /HostComposerDraft/)
    assert.match(voice, /inputMode="area"/)
    const css = readFileSync(join(here, './voice-first-composer.css'), 'utf8')
    assert.match(
      css,
      /\.voice-first-composer-box\.is-native-menu[\s\S]*?user-select:\s*text/,
    )
    assert.match(
      css,
      /\.voice-first-composer-box\.is-native-menu[\s\S]*?-webkit-touch-callout:\s*default/,
    )
    assert.doesNotMatch(css, /letter-spacing:\s*0\.12em/)
    assert.match(css, /letter-spacing:\s*normal/)
  })

  it('writes studio model picks through the shared slot helpers', () => {
    const view = readStudioViewSource()
    assert.match(view, /officialCustomizeDialogueBody/)
    assert.match(view, /applyLocalDialogueBinding/)
    assert.match(view, /studioWriteTier/)
    assert.doesNotMatch(view, /resolveTextSlotLabel/)
    assert.doesNotMatch(view, /unbindTextOnDevice/)
  })

  it('opens a plus panel instead of a flat ActionMenu list', () => {
    const composer = readFileSync(join(here, '../StudioComposer.tsx'), 'utf8')
    const panel = readFileSync(
      join(here, '../StudioComposerPlusPanel.tsx'),
      'utf8',
    )
    const css = readStudioCss()
    assert.match(composer, /StudioComposerPlusPanel/)
    assert.doesNotMatch(composer, /StudioComposerModelPicker/)
    assert.doesNotMatch(composer, /studio-model-chip/)
    assert.doesNotMatch(composer, /modelChipLabel/)
    assert.match(panel, /studio\.composer\.album/)
    assert.match(panel, /showOutputTab/)
    assert.match(panel, /output: showOutputTab/)
    assert.match(panel, /studio\.composer\.liveOutput/)
    assert.match(panel, /studio\.heavy\.label/)
    assert.match(panel, /showHeavy/)
    assert.match(panel, /heavyEnabled/)
    assert.match(panel, /liveOutputEnabled/)
    assert.match(composer, /liveOutputEnabled/)
    assert.match(composer, /onLiveOutputChange/)
    assert.match(composer, /showHeavy/)
    assert.match(composer, /onHeavyChange/)
    assert.doesNotMatch(panel, /不用勾选/)
    assert.doesNotMatch(panel, /即使没有勾选/)
    assert.match(composer, /ComposerPlusIcon/)
    assert.doesNotMatch(composer, /ActionMenu/)
    assert.doesNotMatch(composer, /effortMenuItems/)
    assert.doesNotMatch(composer, /modelMenuItems/)
    assert.doesNotMatch(composer, /studio-composer-plus-effort/)
    assert.doesNotMatch(composer, /has-effort-label/)
    assert.doesNotMatch(composer, /studio-heavy-chip/)
    assert.match(panel, /studio-plus-panel/)
    assert.match(panel, /studio-plus-body/)
    assert.match(panel, /studio-plus-section/)
    assert.match(panel, /studio-plus-tiles/)
    assert.match(panel, /studio-plus-switch/)
    assert.match(panel, /buildStudioPlusTabs/)
    assert.match(panel, /plusTabOverflowEdges/)
    assert.match(panel, /prev\.start === next\.start/)
    assert.match(panel, /data-plus-tab/)
    assert.match(panel, /studio-plus-tablist/)
    assert.doesNotMatch(panel, /studio-plus-thinking/)
    assert.doesNotMatch(panel, /studio-plus-harness/)
    const bodyAt = panel.indexOf('studio-plus-body')
    const tabsAt = panel.indexOf('studio-plus-tabs')
    assert.ok(bodyAt > 0)
    assert.ok(tabsAt > bodyAt)
    const mediaAt = panel.indexOf("activeTab === 'media'", bodyAt)
    const outputAt = panel.indexOf("activeTab === 'output'", bodyAt)
    const flowAt = panel.indexOf("activeTab === 'flow'", bodyAt)
    const modelAt = panel.indexOf("activeTab === 'model'", bodyAt)
    const moreAt = panel.indexOf("activeTab === 'more'", bodyAt)
    assert.ok(mediaAt > bodyAt)
    assert.ok(panel.indexOf('studio-plus-tiles', mediaAt) > mediaAt)
    assert.ok(outputAt > mediaAt)
    assert.ok(flowAt > outputAt)
    assert.ok(modelAt > flowAt)
    assert.ok(moreAt > modelAt)
    assert.ok(panel.indexOf('studio-plus-models', modelAt) > modelAt)
    assert.ok(panel.indexOf('studio-plus-secondary', moreAt) > moreAt)
    assert.ok(panel.indexOf('studio-plus-flow', flowAt) > flowAt)
    assert.match(panel, /studio-plus-providers/)
    assert.match(panel, /studio-plus-models/)
    assert.match(panel, /studio\.composer\.model/)
    assert.match(panel, /providers = \[\]/)
    assert.match(composer, /providers=\{plusProviders\}/)
    assert.doesNotMatch(panel, /studio-plus-model-label/)
    assert.doesNotMatch(panel, /effortPreference/)
    assert.doesNotMatch(panel, /'turbo'/)
    assert.doesNotMatch(panel, /'siege'/)
    assert.doesNotMatch(panel, /'uncapped'/)
    const plusCss = plusSheetCss(css)
    assert.match(plusCss, /\.studio-plus-panel\s*\{/)
    assert.match(plusCss, /\.studio-plus-tiles\s*\{/)
    assert.match(plusCss, /\.studio-plus-panel\s*\{[^}]*overflow:\s*hidden/)
    assert.match(plusCss, /\.studio-plus-panel\s*\{[^}]*min-height:\s*min\(16rem, 50vh, var\(--plus-room, 100vh\)\)/)
    assert.match(plusCss, /\.studio-plus-body\s*\{[^}]*overflow-y:\s*auto/)
    assert.match(plusCss, /\.studio-plus-body\s*\{[^}]*flex:\s*1 1 auto/)
    assert.match(plusCss, /\.studio-plus-body\s*\{[^}]*min-height:\s*0/)
    assert.match(plusCss, /\.studio-plus-section\s*\{[^}]*flex:\s*0 0 auto/)
    assert.match(plusCss, /\.studio-plus-switch\s*\{[^}]*min-height:\s*44px/)
    assert.doesNotMatch(plusCss, /\.studio-plus-harness\s*\{/)
    assert.doesNotMatch(plusCss, /\.studio-plus-model-block\s*\{/)
    assert.doesNotMatch(plusCss, /\.studio-plus-switches\s*\{[^}]*flex:\s*1/)
    assert.doesNotMatch(plusCss, /\.studio-plus-section\s*\{[^}]*flex:\s*1/)
    assert.match(plusCss, /\.studio-plus-models\s*\{[^}]*flex:\s*0 0 auto/)
    assert.doesNotMatch(plusCss, /\.studio-plus-models\s*\{[^}]*flex:\s*1[;}]/)
    assert.match(plusCss, /\.studio-plus-tablist\s*\{[^}]*overflow-x:\s*auto/)
    assert.match(plusCss, /\.studio-plus-tab\s*\{[^}]*flex:\s*0 0 auto/)
    assert.match(plusCss, /\.studio-plus-tabs\s*\{[^}]*height:\s*48px/)
    assert.match(plusCss, /\.studio-plus-tabs\s*\{[^}]*min-height:\s*48px/)
    assert.match(plusCss, /\.studio-plus-tabs\s*\{[^}]*max-height:\s*48px/)
    assert.match(plusCss, /\.studio-plus-tab\.is-active\s*\{[^}]*box-shadow:\s*inset 0 -2px 0/)
    assert.match(plusCss, /\.studio-plus-tabs\.is-overflow-end/)
    assert.match(plusCss, /-webkit-mask-image/)
    assert.match(plusCss, /\.studio-plus-tab-nudge/)
    assert.doesNotMatch(plusCss, /\.studio-plus-tab\s*\{[^}]*flex:\s*1[;}]/)
    assert.doesNotMatch(plusCss, /\.studio-plus-tab\s*\{[^}]*border-radius:\s*999px/)
    assert.doesNotMatch(
      plusCss,
      /\.studio-plus-tab\.is-active\s*\{[^}]*background:\s*var\(--color-text\)/,
    )
    assert.doesNotMatch(plusCss, /\.studio-plus-provider\s*\{[^}]*border-radius:\s*999px/)
    assert.doesNotMatch(
      plusCss,
      /\.studio-plus-provider\.is-active\s*\{[^}]*background:\s*var\(--color-text\)/,
    )
    assert.doesNotMatch(
      plusCss,
      /\.studio-plus-tablist\s*\{[^}]*scrollbar-width:\s*none/,
    )
    assert.doesNotMatch(css, /\.studio-model-chip\s*\{/)
    assert.doesNotMatch(css, /\.studio-model-picker\s*\{/)
    assert.match(css, /\.studio-plus-radio/)
    const view = readStudioViewSource()
    const plusAt = view.indexOf('const plusProviders')
    const plusBlock = view.slice(plusAt, view.indexOf('plusSecondaryItems', plusAt))
    assert.match(plusBlock, /buildStudioComposerModelGroups/)
    assert.match(plusBlock, /isOfficialAiProviderAvailable/)
    assert.match(plusBlock, /isByokUiUnlocked/)
    assert.doesNotMatch(plusBlock, /if \(isByokUiUnlocked\(\)\) \{[\s\S]*\} else \{/)
    assert.doesNotMatch(plusBlock, /localModelsForSlot\(live, 'text'\)/)
    assert.doesNotMatch(view, /showHeavy: features\.showHeavyToggle/)
    assert.doesNotMatch(view, /onHeavyChange/)
    assert.doesNotMatch(view, /onThinkingChange/)
    assert.doesNotMatch(view, /onLiveOutputChange/)
    assert.doesNotMatch(view, /harnessSwitches/)
    assert.doesNotMatch(view, /id: 'heavy'/)
    assert.doesNotMatch(view, /heavyConfirmOpen/)
    assert.doesNotMatch(view, /loadShowHeavyToggle/)
    assert.doesNotMatch(view, /settings\.heavyToggle/)
    assert.match(view, /subscribeStudioDevPrefs/)
  })

  it('shipping plus flow options stay empty (retired 轻量/极简 ignored at resolve)', () => {
    const panel = readFileSync(
      join(here, '../StudioComposerPlusPanel.tsx'),
      'utf8',
    )
    const composer = readFileSync(join(here, '../StudioComposer.tsx'), 'utf8')
    const view = readStudioViewSource()
    const zh = readFileSync(
      join(here, '../../lib/i18n/locales/zh-CN/studio.ts'),
      'utf8',
    )
    const en = readFileSync(
      join(here, '../../lib/i18n/locales/en/studio.ts'),
      'utf8',
    )
    const settingsZh = readFileSync(
      join(here, '../../lib/i18n/locales/zh-CN/settings.ts'),
      'utf8',
    )
    const css = readStudioCss()
    assert.match(panel, /studio-plus-flow/)
    assert.match(panel, /studio\.composer\.flow/)
    assert.match(composer, /flowOptions/)
    assert.doesNotMatch(view, /StudioPlusFlowOption/)
    assert.doesNotMatch(view, /flowOptions/)
    assert.doesNotMatch(view, /APP_FLOW_PACK_IDS/)
    assert.doesNotMatch(
      view,
      /const kinds: AppFlowKind\[\] = \['minimal', 'light', 'standard'\]/,
    )
    assert.match(zh, /'studio\.composer\.flow': '流程'/)
    assert.match(zh, /'studio\.composer\.plusTab\.output': '输出'/)
    assert.match(zh, /'studio\.composer\.plusTab\.more': '其他'/)
    assert.match(zh, /'studio\.composer\.plusTabs\.prev': '前面的分类'/)
    assert.match(en, /'studio\.composer\.plusTab\.output': 'Output'/)
    assert.doesNotMatch(zh, /可以左右滑动|可以横向/)
    assert.match(zh, /'studio\.composer\.liveOutput': '边写边显示'/)
    assert.match(en, /'studio\.composer\.liveOutput': 'Show as it writes'/)
    assert.doesNotMatch(zh, /网页套件/)
    assert.match(settingsZh, /'settings\.studioHarness\.pack\.suite': '极简'/)
    assert.match(settingsZh, /'settings\.studioHarness\.pack\.standalone': '轻量'/)
    assert.match(settingsZh, /'settings\.studioHarness\.pack\.app': '轻应用'/)
    assert.doesNotMatch(panel, /独立网页/)
    assert.doesNotMatch(panel, /网页套件/)
    assert.doesNotMatch(panel, /minicpm/)
    assert.doesNotMatch(panel, /2B/)
    assert.doesNotMatch(view, /独立网页/)
    assert.doesNotMatch(view, /网页套件/)
    assert.match(css, /\.studio-plus-flow\s*\{/)
    assert.match(css, /\.studio-plus-flow-option/)
  })

  it('keeps plus harness switch slots but Studio no longer mounts them', () => {
    const composer = readFileSync(join(here, '../StudioComposer.tsx'), 'utf8')
    const panel = readFileSync(
      join(here, '../StudioComposerPlusPanel.tsx'),
      'utf8',
    )
    const css = readStudioCss()
    const view = readStudioViewSource()
    const developer = readFileSync(
      join(here, '../DeveloperSettingsPanel.tsx'),
      'utf8',
    )
    const features = readFileSync(
      join(here, '../../views/studio/pieces/features.ts'),
      'utf8',
    )
    assert.match(composer, /harnessSwitches/)
    assert.match(panel, /harnessSwitches/)
    assert.match(panel, /studio-plus-switches/)
    assert.match(panel, /activeTab === 'flow'/)
    assert.match(panel, /studio-plus-body/)
    assert.match(panel, /item\.onChange/)
    assert.doesNotMatch(panel, /item\.onChange\([\s\S]{0,80}onClose/)
    const plusCss = plusSheetCss(css)
    assert.doesNotMatch(plusCss, /\.studio-plus-harness\s*\{/)
    assert.doesNotMatch(
      plusCss,
      /\.studio-plus-switches\s*\{[^}]*overflow-y:\s*auto/,
    )
    assert.doesNotMatch(view, /harnessPlusSwitchKeys/)
    assert.doesNotMatch(view, /absorbPlusSwitchKeys\(/)
    assert.doesNotMatch(view, /harnessSwitches/)
    assert.match(developer, /settings\.devCreate\.title/)
    assert.match(developer, /setAbsorbFlag/)
    assert.match(developer, /saveThinkingEnabled/)
    assert.match(developer, /saveLiveOutput/)
    assert.match(developer, /saveAllowHeavyProjects/)
    assert.match(developer, /studio\.heavy\.confirmTitle/)
    assert.match(features, /harnessSurface\?:/)
    assert.doesNotMatch(view, /StudioHarnessSettingsPanel/)
  })

  it('composer close stays on the field', () => {
    const view = readStudioViewSource()
    const composer = readFileSync(join(here, '../StudioComposer.tsx'), 'utf8')
    const css = readStudioCss()
    assert.doesNotMatch(view, /useMascotSurface/)
    assert.doesNotMatch(view, /studio-mascot-composer-head/)
    assert.doesNotMatch(view, /onHide=\{\(\) => setComposerOpen\(false\)\}/)
    assert.match(composer, /studio-composer-field-close/)
    assert.match(css, /studio-composer-field-close/)
    assert.doesNotMatch(css, /studio-mascot-/)
  })

  it('keeps icons inside the full-width field and stacks them on the bottom row', () => {
    const composer = readFileSync(join(here, '../StudioComposer.tsx'), 'utf8')
    const voice = readFileSync(join(here, '../VoiceFirstComposer.tsx'), 'utf8')
    const hostChat = readFileSync(join(here, '../HostChatThreadFrame.tsx'), 'utf8')
    const css = readFileSync(join(here, './voice-first-composer.css'), 'utf8')
    const layout = readFileSync(join(here, './composerBoxLayout.ts'), 'utf8')
    const icons = readFileSync(join(here, './ComposerIcons.tsx'), 'utf8')
    assert.match(composer, /studio-composer-bar/)
    assert.doesNotMatch(composer, /ComposerCameraIcon/)
    assert.doesNotMatch(composer, /leading=\{cameraBtn\}/)
    assert.match(composer, /ComposerPlusIcon/)
    assert.match(composer, /studio-composer-send/)
    assert.match(composer, /aside=\{plusMenu\}/)
    assert.match(composer, /trailing=\{/)
    assert.match(composer, /studio\.composer\.speechSettings/)
    assert.match(composer, /plusSecondaryItems/)
    assert.match(composer, /StudioComposerPlusPanel/)
    assert.doesNotMatch(composer, /leading=\{plusMenu\}/)
    assert.match(voice, /voice-first-composer-trail/)
    assert.match(voice, /trailRef/)
    assert.match(voice, /measureComposerNeedsMultiline\(\{/)
    assert.doesNotMatch(voice, /lead: leadRef\.current/)
    assert.doesNotMatch(voice, /trail: trailRef\.current/)
    assert.match(voice, /voice-first-composer-box/)
    assert.match(voice, /is-multiline/)
    assert.match(voice, /aside = null/)
    assert.doesNotMatch(voice, /voice-first-composer-row/)
    assert.doesNotMatch(voice, /voice-first-composer-actions/)
    assert.doesNotMatch(hostChat, /ComposerCameraIcon/)
    assert.doesNotMatch(hostChat, /leading=\{/)
    assert.match(hostChat, /aside=\{/)
    assert.match(hostChat, /trailing=\{/)
    assert.match(hostChat, /library\.assistant\.album/)
    assert.match(hostChat, /library\.assistant\.camera/)
    assert.match(icons, /export function ComposerCameraIcon/)
    assert.match(css, /\.voice-first-composer-trail\s*\{/)
    assert.match(css, /grid-template-areas: 'lead input trail'/)
    assert.match(
      css,
      /grid-template-areas:\s*'input input'\s+'lead trail'/,
    )
    assert.match(
      css,
      /\.voice-first-composer-box\.is-multiline:not\(\.has-lead\)\s*\{[\s\S]*?'input input'[\s\S]*?'trail trail'/,
    )
    assert.doesNotMatch(css, /\.voice-first-composer-actions\s*\{/)
    assert.match(layout, /composerStackedInnerWidth/)
    assert.match(layout, /if \(inner <= 0\) return false/)
    assert.doesNotMatch(layout, /if \(inner <= 0\) return true/)
    assert.doesNotMatch(css, /studio-composer-shortcut/)
    assert.doesNotMatch(composer, /studio-wechat-bar/)
    assert.doesNotMatch(composer, /studio-heavy-chip/)
    assert.match(composer, /variant === 'full' \? \(/)
    assert.doesNotMatch(composer, /variant === 'full' && !showSend/)
  })

  it('clusters trail icons in the shared composer box, including host chat', () => {
    const css = readFileSync(join(here, './voice-first-composer.css'), 'utf8')
    const studio = readStudioCss()
    const hostChat = readFileSync(join(here, '../HostChatThreadFrame.tsx'), 'utf8')
    assert.match(css, /--composer-icon-size:\s*32px/)
    assert.match(
      css,
      /\.voice-first-composer-trail\s*\{[\s\S]*?gap:\s*0;/,
    )
    assert.match(
      css,
      /\.voice-first-composer-toggle\s*\{[\s\S]*?width:\s*var\(--composer-icon-size\)/,
    )
    assert.match(
      css,
      /\.voice-first-composer-box \.library-compose-plus \.btn\s*\{[\s\S]*?width:\s*var\(--composer-icon-size\)/,
    )
    assert.match(
      studio,
      /\.studio-composer-icon\.btn,\s*\.studio-composer-plus \.btn\s*\{[\s\S]*?width:\s*32px/,
    )
    assert.match(hostChat, /library-compose-plus/)
    assert.match(hostChat, /VoiceFirstComposer/)
    assert.doesNotMatch(studio, /\.studio-create-sheet-foot[^{]*\{[^}]*--composer-icon-size/)
    assert.doesNotMatch(
      css,
      /\.voice-first-composer-toggle\s*\{[\s\S]*?width:\s*44px/,
    )
    assert.doesNotMatch(
      css,
      /\.voice-first-composer-box \.studio-composer-plus \.btn[\s\S]*?width:\s*44px/,
    )
  })

  it('host chat / organize assistant can open speech settings to start the model', () => {
    const hostChat = readFileSync(join(here, '../HostChatThreadFrame.tsx'), 'utf8')
    const pages = readFileSync(
      join(here, '../../home-customize/pages.tsx'),
      'utf8',
    )
    const host = readFileSync(join(here, '../../app/HostSwipePage.tsx'), 'utf8')
    assert.match(hostChat, /onOpenSpeechSettings=\{onOpenSpeechSettings\}/)
    assert.match(pages, /onOpenSpeechSettings=\{host\.onOpenSpeechSettings\}/)
    assert.match(host, /onOpenSpeechSettings=\{/)
    assert.match(host, /settingsPage: 'speech'/)
  })

  it('keeps the dock sheet chrome to a grabber and close icon', () => {
    const head = readFileSync(
      join(here, '../../views/studio/StudioModifyPanelHead.tsx'),
      'utf8',
    )
    assert.match(head, /studio-dock-grabber/)
    assert.match(head, /studio-dock-close/)
    assert.doesNotMatch(head, /studio.chat.new/)
    assert.doesNotMatch(head, /studio.chat.collapse/)
    assert.match(head, /studio.aria.collapseChat/)
    assert.doesNotMatch(head, /studio.aria.seeProgress/)
  })

  it('guides quoted plan replies in the composer, not with generic send copy', () => {
    const composer = readFileSync(join(here, '../StudioComposer.tsx'), 'utf8')
    const css = readStudioCss()
    const zh = readFileSync(
      join(here, '../../lib/i18n/locales/zh-CN/studio.ts'),
      'utf8',
    )
    const en = readFileSync(
      join(here, '../../lib/i18n/locales/en/studio.ts'),
      'utf8',
    )
    assert.match(composer, /data-testid="create-plan-quote-hint"/)
    assert.match(composer, /studio.createPlan.quoteHint/)
    assert.match(
      composer,
      /quote\s*\?\s*tr\('studio.createPlan.quotePlaceholder'\)/,
    )
    assert.match(composer, /placeholder=\{fieldPlaceholder\}/)
    assert.match(composer, /ariaLabel=\{quote \? fieldPlaceholder : undefined\}/)
    assert.match(css, /\.studio-composer-quote \{[^}]*align-items:\s*flex-start/)
    assert.match(css, /\.studio-composer-quote-hint\s*\{/)
    assert.match(zh, /'studio\.createPlan\.quoteHint': '写下意见'/)
    assert.match(zh, /'studio\.createPlan\.quotePlaceholder': '说明此项如何修改'/)
    assert.match(en, /'studio\.createPlan\.quoteHint': 'Write an opinion'/)
    assert.match(
      en,
      /'studio\.createPlan\.quotePlaceholder': 'Write how to change this'/,
    )
    assert.doesNotMatch(zh, /quoteHint': '[^']*输入框/)
    assert.doesNotMatch(zh, /quotePlaceholder': '[^']*(输入框|可以在|发消息)/)
  })

  it('keeps a dense wait strip in simple-mode dock while busy', () => {
    const panel = readFileSync(
      join(here, '../../views/studio/StudioModifyPanel.tsx'),
      'utf8',
    )
    assert.match(panel, /simpleMode && busy && !showSheet/)
    assert.match(panel, /dense=\{simpleMode && !showStatusOnly\}/)
  })

  it('hides the voice entry in StudioComposer when speech.asr host space is inactive', () => {
    const composer = readFileSync(join(here, '../StudioComposer.tsx'), 'utf8')
    const voice = readFileSync(join(here, '../VoiceFirstComposer.tsx'), 'utf8')
    assert.match(composer, /isHostSpaceActive\('speech\.asr'\)/)
    assert.match(composer, /showVoiceEntry=\{voiceInstalled\}/)
    assert.match(composer, /voiceInstalled && onOpenSpeechSettings/)
    assert.match(voice, /voiceAvailable:\s*voiceEntryOn && voiceAvailable/)
  })
})
