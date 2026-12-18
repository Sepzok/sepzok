import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8')

describe('surface mark contract', () => {
  it('marks the running app underneath as official and the Test phone as test', () => {
    const under = read('views/studio/view/StudioCreateUnderlayRun.tsx')
    assert.match(under, /runReady && !sceneInSheet \? \(\s*<SurfaceMark kind="official"/)
    assert.doesNotMatch(under, /SurfaceMark key=\{reloadToken\}/)
    const float = read('components/PreviewFloatWindow.tsx')
    assert.match(float, /createIm && !inlineScene && !nativeIsolatePreview \? \(\s*<SurfaceMark kind="test"/)
  })

  it('installed phone preview sends the Test label to the native frame', () => {
    assert.match(read('components/PreviewFrame.tsx'), /surfaceMark: createPreview \? t\('studio\.surface\.test'\) : ''/)
    assert.match(read('lib/studioAgentNative.ts'), /surfaceMark: rect\.surfaceMark \?\? ''/)
    const kt = readFileSync(
      new URL('../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt', import.meta.url),
      'utf8',
    )
    assert.match(kt, /\.surface-mark\{[^}]*pointer-events:none/)
    assert.match(kt, /\$\{surfaceMarkScript\(\)\}/)
  })

  it('is an overlay: no pointer input, no flow, safe-area aware', () => {
    const css = read('styles/studio/studio-preview-stage.css')
    const start = css.indexOf('.surface-mark {')
    const rule = css.slice(start, css.indexOf('}', start))
    assert.match(rule, /position:\s*absolute/)
    assert.match(rule, /pointer-events:\s*none/)
    assert.match(rule, /var\(--safe-top/)
  })

  it('web and native fade at the same time', () => {
    const tsx = read('components/SurfaceMark.tsx')
    const ts = Number(/SURFACE_MARK_VISIBLE_MS = (\d+)/.exec(tsx)?.[1])
    const kt = readFileSync(
      new URL('../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt', import.meta.url),
      'utf8',
    )
    assert.equal(Number(/SURFACE_MARK_VISIBLE_MS = (\d+)/.exec(kt)?.[1]), ts)
  })

  it('is a 45 degree corner ribbon on web and native', () => {
    const css = read('styles/studio/studio-preview-stage.css')
    const band = css.slice(css.indexOf('.surface-mark__band {'))
    assert.match(band.slice(0, band.indexOf('}')), /rotate\(45deg\)/)
    const kt = readFileSync(
      new URL('../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt', import.meta.url),
      'utf8',
    )
    assert.match(kt, /\.surface-mark-band\{[^}]*rotate\(45deg\)/)
  })

  it('the band above the sheet and a collapse control both enter the app', () => {
    const stage = read('views/studio/view/StudioViewStage.tsx')
    // Peek hit-target mounts whenever the sheet is open — not only when run
    // is ready — so a not-ready tap can toast instead of silently doing nothing.
    assert.match(
      stage,
      /showCreateSheet && previewStack !== 'fullscreen' \? \(/,
    )
    assert.doesNotMatch(
      stage,
      /showCreateSheet &&\s*previewStack !== 'fullscreen' &&\s*studioBag\.createModeRunEnabled/,
    )
    assert.match(stage, /resolveCreateRevealTap/)
    assert.match(stage, /studio\.create\.revealNotReady/)
    assert.match(stage, /openCreateRun\(\)/)
    assert.match(stage, /<HostToast[\s\S]*overApp/)
    assert.doesNotMatch(
      stage,
      /setError\(tr\('studio\.create\.revealNotReady'\)/,
    )
    const block = read('views/studio/view/StudioCreateSheetBlock.tsx')
    assert.match(block, /onCollapse=\{createModeRunEnabled \? openCreateRun : undefined\}/)
    // The grabber is the collapse handle (one tap folds the sheet to the app).
    assert.match(read('views/studio/StudioCreateSheet.tsx'), /data-testid="create-sheet-collapse"/)
    const css = read('styles/studio/studio-create-sheet-body.part2.css')
    const reveal = css.slice(css.indexOf('.studio-create-reveal {'))
    const rule = reveal.slice(0, reveal.indexOf('}'))
    assert.match(rule, /z-index:\s*1/)
    assert.match(rule, /bottom:\s*var\(--context-sheet-height/)
    const nav = read('views/studio/view/useStudioCreateNav.tsx')
    assert.match(nav, /resolveCreateModeOccupancyPreview/)
    assert.match(nav, /isCreateRunUnderlayReady/)
  })
})
