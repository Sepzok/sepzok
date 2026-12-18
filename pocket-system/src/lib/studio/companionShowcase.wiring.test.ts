import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

describe('companion showcase wiring', () => {
  it('keeps plan and preview on the create context sheet, run fullscreen', () => {
    const activate = read('src/light-app/activate.tsx')
    const sheet = read('src/views/studio/StudioCreateSheet.tsx')
    assert.doesNotMatch(sheet, /ContextSheetSegment/)
    assert.match(sheet, /getCompanionPageBody\(LIGHT_APP_PAGE\.plan\)/)
    // Run is not a companion page: it collapses the sheet onto the running app.
    assert.doesNotMatch(activate, /PAGE\.run/)
    assert.match(activate, /onActivate: \(\) => host\.openRun\(\)/)
    assert.match(activate, /isCreateContextSheetPeerStage/)
  })

  it('dims the scene with a studio scrim while plan/preview stay on the sheet', () => {
    const sheet = read('src/views/studio/StudioCreateSheet.tsx')
    const createCss = read('src/styles/studio/studio-context-sheet-create.css')
    const previewCss = read('src/styles/studio/studio-preview-stage.css')
    assert.match(createCss, /\.studio\.is-create-sheet[\s\S]*::before/)
    assert.match(createCss, /--color-scrim/)
    assert.doesNotMatch(
      previewCss,
      /\.studio\.is-create-sheet:not\(\.is-create-preview-framed\):not\(\.is-create-preview-full\)\s+\.studio-body\s*\{[^}]*opacity:\s*0/s,
    )
    const state = read('plugins/agent-companion/web/state.ts')
    // The plugin knows no package's stage ids: a peer face is the stage's own flag.
    assert.match(state, /stage\.face === 'peer'/)
    assert.doesNotMatch(state, /isCreateContextSheetPeerStage/)
    assert.doesNotMatch(sheet, /ContextSheetSegment/)
  })

  it('tags bubble and chrome anchors and marks manual opens', () => {
    const bubble = read('src/views/studio/StudioBubblePageLinks.tsx')
    assert.match(bubble, /data-showcase-anchor=\{action\}/)
    assert.match(bubble, /data-showcase-tier="bubble"/)
    assert.match(bubble, /setCreatePageOpenSource\('manual'\)/)
    const chrome = read('src/components/AgentCompanionChrome.tsx')
    assert.match(chrome, /data-showcase-tier=\{/)
    assert.match(chrome, /setCreatePageOpenSource\('manual'\)/)
  })

  it('system opens stamp system source before setCreatePage', () => {
    const handlers = read('src/views/studio/view/useStudioAskHandlers.ts')
    assert.match(handlers, /setCreatePageOpenSource\('system'\)/)
    assert.match(handlers, /shouldBlockLeaveDuringShowcase/)
  })

  it('ships the corp think panel as plan chapters with a step/full toggle', () => {
    const css = read('src/styles/studio/studio-showcase.css')
    const companionCss = read('src/styles/studio/studio-agent-companion.css')
    assert.match(css, /\.studio-plan-chapter\b/)
    assert.match(css, /@keyframes studio-think-bounce/)
    assert.match(css, /letter-spacing: -0\.01em/)
    assert.match(css, /\.studio-plan-chapter-lines li\.on/)
    assert.match(css, /\.studio-plan-view-toggle/)
    assert.match(css, /scroll-snap-type:\s*none/)
    assert.doesNotMatch(css, /scroll-snap-align:\s*start/)
    assert.match(css, /\.studio-plan-chapter-next/)
    assert.doesNotMatch(css, /@keyframes studio-plan-chapter-next-chevron-bounce/)
    assert.doesNotMatch(
      css,
      /\.studio-plan-chapter-next\.is-bouncing/,
    )
    assert.match(css, /\.studio-plan-chapter-next-chevron-mark/)
    assert.doesNotMatch(
      css,
      /\.studio-plan-chapter-next-chevron\s*\{[^}]*margin-top:\s*-3px/,
    )
    assert.match(css, /justify-content:\s*flex-start/)
    assert.match(
      css,
      /\.studio-plan-chapter-next:hover[\s\S]*\.studio-plan-chapter-next-chevron[\s\S]*transform:\s*translateY\(2px\)/,
    )
  // A bare chevron: no circle frame; static until hover/focus.
    const nextRule =
      css.match(/\.studio-plan-chapter-next\s*\{[^}]*\}/)?.[0] ?? ''
    assert.ok(nextRule)
    assert.doesNotMatch(nextRule, /border-radius|box-shadow|border:\s*1px/)
    assert.match(nextRule, /background:\s*transparent/)
    const markRule =
      css.match(/\.studio-plan-chapter-next-chevron-mark\s*\{[^}]*\}/)?.[0] ??
      ''
    assert.doesNotMatch(markRule, /rotate|border-right|border-bottom/)
    assert.doesNotMatch(
      css,
      /\.studio-plan-chapter-next-chevron-mark\s*\{[^}]*animation:/,
    )
    // Centered at the bottom edge so it never meets the stop key at the right.
    assert.match(css, /\.studio-plan-chapter-next\s*\{[^}]*left:\s*50%/)
    assert.match(companionCss, /\.sepzok-companion-page-head-trail/)
    assert.match(companionCss, /\.sepzok-companion-page-modal-panel[\s\S]*overflow:\s*hidden/)
    const view = read('src/views/studio/CreatePlanChaptersView.tsx')
    // The logo moved to the making line; a chapter head is a plain label.
    assert.doesNotMatch(view, /studio-plan-chapter-logo|<img/)
    assert.doesNotMatch(css, /studio-plan-chapter-logo/)
    assert.match(view, /safeIndex === 0 && thinking/)
    assert.match(view, /studio\.createPlan\.thinking/)
    assert.doesNotMatch(view, /scrollIntoView/)
    assert.match(view, /has-more-below/)
    assert.match(view, /create-plan-chapter-nav/)
    assert.match(view, /create-plan-chapter-tab/)
    assert.match(view, /is-immersive/)
    assert.match(view, /planChapterIndexForVisibleCount/)
    assert.match(view, /planChapterIndexForItemId/)
    assert.match(view, /scrollHeight > root\.clientHeight/)
    assert.match(view, /create-plan-next-chapter/)
    assert.match(view, /studio-plan-chapter-next-chevron-mark/)
    assert.match(view, /<svg\s+className="studio-plan-chapter-next-chevron-mark"/)
    assert.match(view, /studio\.createPlan\.nextChapter/)
    assert.match(view, /onQuote/)
    assert.match(view, /createPlanQuoteMatches/)
    assert.match(view, /create-plan-chapter-line-quote/)
    assert.match(view, /kind: 'item'/)
    assert.match(view, /itemId: line\.itemId/)
    assert.match(css, /studio-plan-chapter-nav/)
    assert.match(css, /studio-plan-chapter-tab/)
    assert.match(css, /is-immersive/)
    assert.match(css, /li\.is-quoteable button\.studio-plan-chapter-line-label/)
    assert.match(css, /li\.is-selected/)
    assert.doesNotMatch(css, /border-radius:\s*999px/)
    const pin = read('src/views/studio/CreatePlanPin.tsx')
    assert.match(pin, /CreatePlanChaptersView/)
    assert.match(pin, /CreatePlanChaptersView[\s\S]*onQuote=\{onQuote\}/)
    assert.match(pin, /CreatePlanChaptersView[\s\S]*quote=\{quote\?\.source === 'plan' \? quote : null\}/)
    assert.match(pin, /registerCompanionPageHead/)
    assert.match(pin, /create-plan-view-toggle/)
    assert.doesNotMatch(pin, /create-plan-mode-/)
    const chrome = read('src/components/AgentCompanionChrome.tsx')
    assert.match(chrome, /getCompanionPageHead/)
    assert.match(chrome, /sepzok-companion-page-head-trail/)
    assert.match(read('src/lib/studio/companionPageHeads.ts'), /registerCompanionPageHead/)
    const hook = read('src/views/studio/view/useCompanionShowcase.ts')
    assert.match(hook, /thinkingShownRef/)
    assert.match(hook, /peekSeamlessPreviewHandoff/)
    assert.doesNotMatch(
      hook,
      /peekSeamlessPreviewHandoff[\s\S]{0,400}applyCreatePage\('process'\)/,
    )
    assert.doesNotMatch(
      hook,
      /handoffPreview[\s\S]{0,220}phase:\s*'done'/,
    )
  })

  it('keeps compact plan chapters in the create sheet peer scrollport', () => {
    const css = read('src/styles/studio/studio-showcase.css')
    const createCss = read('src/styles/studio/studio-context-sheet-create.css')
    assert.doesNotMatch(css, /min-height: calc\(100% - 4px\)/)
    assert.match(css, /\.studio-plan-chapter-head[\s\S]*background:/)
    assert.match(css, /has-more-below/)
    assert.match(css, /overscroll-behavior: contain/)
    assert.match(css, /scroll-snap-type:\s*none/)
    assert.match(css, /\.studio-plan-chapters\.is-immersive/)
    assert.match(createCss, /\.studio-create-peer-page/)
    // The plan floor shares the base sheet's glass; no second opaque layer.
    assert.match(createCss, /\.studio-create-sheet\.base-chat-create \{[^}]*background:\s*var\(--glass-sheet-bg\)/)
    assert.doesNotMatch(createCss, /is-plan-floor[^{]*\{[^}]*background(-color)?:\s*(#|rgb|var\(--chat-sheet-bg)/)
    assert.match(read('src/views/studio/StudioCreateSheet.tsx'), /create-plan-page/)
  })

  it('gives the preview glass the device top and bottom safe insets', () => {
    const float = read('src/components/PreviewFloatWindow.tsx')
    assert.match(float, /framed=\{framedBezel > 0\}/)
    const device = read('src/components/PreviewDeviceFrame.tsx')
    assert.match(device, /const phone = bezel \|\| framed/)
    const dev = read('src/lib/previewDevice.ts')
    const top = dev.match(/PREVIEW_SAFE_TOP = (\d+)/)?.[1]
    const bottom = dev.match(/PREVIEW_SAFE_BOTTOM = (\d+)/)?.[1]
    const kt = read(
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt',
    )
    assert.match(kt, new RegExp(`BEZEL_SAFE_TOP_PX = ${top}\\b`))
    assert.match(kt, new RegExp(`BEZEL_SAFE_BOTTOM_PX = ${bottom}\\b`))
    assert.match(kt, /source:"sepzok-host-layout"/)
    assert.match(kt, /setProperty\("--safe-t"/)
    assert.match(kt, /contentDocument/)
  })

  it('plays the corp skeleton and scan on the preview device itself', () => {
    const css = read('src/styles/studio/studio-showcase.css')
    assert.match(css, /@keyframes studio-preview-scan/)
    assert.match(css, /@keyframes studio-preview-skel/)
    assert.match(css, /clip-path: inset\(0 0 100% 0\)/)
    assert.match(css, /\[data-scan\]:not\(\[data-scan-native\]\) > \.preview-float-scene/)
    assert.match(css, /--scan-scale/)
    assert.match(css, /linear-gradient\(90deg, transparent, #4b8dfa, transparent\)/)
    const float = read('src/components/PreviewFloatWindow.tsx')
    assert.match(float, /usePreviewScan\(/)
    assert.match(float, /preview-scan-layer/)
    const scan = read('src/components/usePreviewScan.ts')
    assert.match(scan, /studioAgentPreviewReveal\('arm'\)/)
    assert.match(scan, /studioAgentPreviewReveal\('skeleton'\)/)
    assert.match(scan, /studioAgentPreviewReveal\('start'/)
    assert.match(scan, /studioAgentPreviewReveal\('cancel'\)/)
    assert.match(scan, /previewScanEpoch/)
    const store = read('src/lib/studio/companionShowcaseStore.ts')
    assert.match(store, /export function requestPreviewDeviceScan/)
    const agentRun = read('src/views/studio/useStudioAgentRun.ts')
    assert.match(agentRun, /onReload:\s*\(\)\s*=>\s*requestPreviewDeviceScan\(\)/)
    const hook = read('src/views/studio/view/useCompanionShowcase.ts')
    assert.match(hook, /if \(kind === 'preview'\) requestPreviewDeviceScan\(\)/)
    assert.match(hook, /waitPreviewScanEnd/)
    // A system reveal stays on the page it opened (the user reads the first
    // version there); only the manual collapse request may close it.
    assert.doesNotMatch(hook, /shouldAutoCollapseShowcase/)
    const runOneBody = hook.slice(
      hook.indexOf('const runOne = '),
      hook.indexOf('const runQueue = '),
    )
    assert.ok(runOneBody.length > 200)
    assert.doesNotMatch(runOneBody, /finishCollapse\(/)
    assert.doesNotMatch(runOneBody, /onCloseRef\.current\(/)
    const manualBody = hook.slice(hook.indexOf('const requestManualCollapse'))
    assert.match(manualBody, /finishCollapse\(kind\)/)
    const showcase = read('src/lib/studio/companionShowcase.ts')
    assert.match(showcase, /shouldSeamlessHandoffPlanToPreview/)
    const kt = read(
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreview.kt',
    )
    assert.match(kt, /fun reveal\(/)
    // The reveal runs on the glass inside the preview document; clipping the overlay view would cut the chassis.
    assert.doesNotMatch(kt, /clipBounds/)
    assert.match(kt, /data-scan/)
    const frameKt = read(
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt',
    )
    assert.match(frameKt, /html\[data-scan='2'\] \.stage/)
    assert.match(frameKt, /\.device::before\{[^}]*#4b8dfa/)
    assert.match(frameKt, /html\[data-scan\] \.stage\{transition:clip-path/)
    assert.match(frameKt, /--scan-scale/)
    assert.match(kt, /sepzok-preview-reveal/)
    const core = read(
      'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt',
    )
    assert.match(core, /"previewReveal" -> ok\(StudioLivePreview\.reveal\(body\)\)/)
  })
})
