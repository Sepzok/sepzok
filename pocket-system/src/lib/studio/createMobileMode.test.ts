import { readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  createPreviewBackMode,
  isCreateModeRunEnabled,
  resolveCreateModeOccupancyPreview,
  resolveCreateModeRunTarget,
  resolveCreateRevealTap,
  shouldAutoOpenCreatePreviewPage,
  tryRestoreCreateSheetFromRunMode,
} from './createMobileMode.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('createMobileMode', () => {
  it('auto-opens preview page on desktop and mobile', () => {
    assert.equal(shouldAutoOpenCreatePreviewPage('desktop'), true)
    assert.equal(shouldAutoOpenCreatePreviewPage('mobile'), true)
  })

  it('phone back from run goes to chat, not framed', () => {
    assert.equal(createPreviewBackMode('fullscreen', 'mobile'), 'im')
    assert.equal(createPreviewBackMode('framed', 'mobile'), 'im')
    assert.equal(createPreviewBackMode('im', 'mobile'), 'im')
  })

  it('desktop back still steps fullscreen to framed', () => {
    assert.equal(createPreviewBackMode('fullscreen', 'desktop'), 'framed')
    assert.equal(createPreviewBackMode('framed', 'desktop'), 'im')
  })

  it('system back restores the create sheet only from create-run, not from a plain sheet or Home run', () => {
    assert.equal(tryRestoreCreateSheetFromRunMode('fullscreen', 'mobile'), 'im')
    assert.equal(tryRestoreCreateSheetFromRunMode('framed', 'mobile'), 'im')
    assert.equal(tryRestoreCreateSheetFromRunMode('fullscreen', 'desktop'), 'framed')
    assert.equal(tryRestoreCreateSheetFromRunMode('im', 'mobile'), null)
    assert.equal(tryRestoreCreateSheetFromRunMode('off', 'mobile'), null)
    const idea = readFileSync(
      join(here, '../../views/studio/view/useStudioIdeaWork.tsx'),
      'utf8',
    )
    assert.match(
      idea,
      /if \(!sessionActive\) return[\s\S]*?pushOverlayBack\([\s\S]*?'create-preview'/,
    )
    const router = readFileSync(
      join(here, '../../app/AppRouter.tsx'),
      'utf8',
    )
    assert.match(router, /tryRestoreCreateSheetFromRunMode/)
    assert.match(router, /__sepzokLastBackVia = 'createPreviewBack'/)
  })

  it('created apps collapse to the underlay app; the home app opens directly', () => {
    assert.equal(resolveCreateModeRunTarget({ isHomeApp: false }), 'create-preview')
    assert.equal(resolveCreateModeRunTarget({ isHomeApp: true }), 'open-run')
  })

  it('each run target needs only its own hook or stage occupancy', () => {
    const base = { occupancyPreview: false, canOpenRun: false }
    assert.equal(isCreateModeRunEnabled({ ...base, target: 'open-run', canOpenRun: true }), true)
    assert.equal(isCreateModeRunEnabled({ ...base, target: 'open-run', occupancyPreview: true }), false)
    assert.equal(
      isCreateModeRunEnabled({ ...base, target: 'create-preview', canOpenRun: true }),
      false,
    )
    assert.equal(
      isCreateModeRunEnabled({ ...base, target: 'create-preview', occupancyPreview: true }),
      true,
    )
  })

  it('peek-band tap enters when run is enabled, otherwise not-ready', () => {
    assert.equal(resolveCreateRevealTap({ runEnabled: true }), 'enter')
    assert.equal(resolveCreateRevealTap({ runEnabled: false }), 'not-ready')
  })

  it('peek dismiss opens when occupancy lags but underlay already shows the app', () => {
    assert.equal(
      resolveCreateModeOccupancyPreview({
        occupancyIsPreview: false,
        underlayReady: true,
      }),
      true,
    )
    assert.equal(
      resolveCreateModeOccupancyPreview({
        occupancyIsPreview: true,
        underlayReady: false,
      }),
      true,
    )
    assert.equal(
      resolveCreateModeOccupancyPreview({
        occupancyIsPreview: false,
        underlayReady: false,
      }),
      false,
    )
    assert.equal(
      isCreateModeRunEnabled({
        target: 'create-preview',
        occupancyPreview: resolveCreateModeOccupancyPreview({
          occupancyIsPreview: false,
          underlayReady: true,
        }),
        canOpenRun: false,
      }),
      true,
    )
    const nav = readFileSync(
      join(here, '../../views/studio/view/useStudioCreateNav.tsx'),
      'utf8',
    )
    assert.match(nav, /isCreateRunUnderlayReady/)
    assert.match(nav, /resolveCreateModeOccupancyPreview/)
    assert.match(
      nav,
      /occupancyIsPreview:\s*occupancy === 'preview'[\s\S]*?underlayReady/,
    )
  })

  it('create has no top run/chat switch; the five-key 运行 collapses to the app', () => {
    const view = readStudioViewSource()
    const nav = readFileSync(
      join(here, '../../views/studio/view/useStudioCreateNav.tsx'),
      'utf8',
    )
    const mode = readFileSync(join(here, 'createMobileMode.ts'), 'utf8')
    assert.doesNotMatch(view, /StudioCreateModeSwitch|createModeSwitchEl|modeSwitch=/)
    assert.doesNotMatch(nav, /StudioCreateModeSwitch|createModeSwitchEl/)
    assert.match(view, /pluginHost\.openRun = \(\) => openCreateRun\(\)/)
    assert.match(view, /pluginHost\.canRun = \(\) => createModeRunEnabled/)
    assert.match(nav, /collapseCreateWindowToRunningApp/)
    assert.doesNotMatch(mode, /open-via-home|OpenViaHome/)
    assert.doesNotMatch(nav, /OpenViaHome/)
    assert.match(mode, /input\.persistCreateReveal\(\)/)
    assert.doesNotMatch(mode, /!input\.pendingCreate\)\s*input\.persistCreateReveal\(\)/)
    assert.match(
      mode,
      /input\.target === 'open-run'[\s\S]*?persistLauncherReveal\(\)\.then\(\(\) => input\.onUseApp\(\)\)/,
    )
    assert.match(mode, /input\.setCreatePreviewMode\('fullscreen'\)/)
    assert.match(view, /shouldAutoOpenCreatePreviewPage/)
    assert.match(view, /createPreviewBackMode/)
    assert.match(
      view,
      /autoMakeBanner &&\s*footConfirmSurface\.kind === 'none'/,
    )
    assert.match(view, /progressGate\.kind === 'none'/)
    assert.match(view, /!\(hudAsk && askPlacement === 'foot'\)/)
    assert.match(view, /is-create-preview-full/)
    assert.match(
      view,
      /fullscreen:\s*previewStack === 'fullscreen'/,
    )
  })

  it('fullscreen create preview is edge-to-edge', () => {
    const css = readStudioCss()
    assert.match(
      css,
      /\.studio\.is-create-preview-full \.studio-body \{[^}]*inset:\s*0/,
    )
    assert.match(
      css,
      /\.studio\.is-create-preview-full \.studio-create-sheet \{[^}]*visibility:\s*hidden/,
    )
    assert.doesNotMatch(css, /studio-create-mode-switch/)
  })

  it('leaving create to open the app goes through History-aware exits only', () => {
    const router = readFileSync(
      join(here, '../../app/AppRouter.tsx'),
      'utf8',
    )
    const onUse = router.match(/onUseApp=\{\(appId\) => \{[\s\S]*?\n              \}\}/)?.[0] ?? ''
    assert.match(onUse, /dropSession\(appId\)/)
    assert.match(onUse, /isForeground\) leaveStudioToRun\(appId, entry\.openedFromRun\)/)
    assert.match(onUse, /else openRun\(appId\)/)
    assert.doesNotMatch(onUse, /^\s*openRun\(appId\)$/m)
    const sheet = readFileSync(
      join(here, '../../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    assert.doesNotMatch(sheet, /create-use|studio-create-sheet-use|onUse\b/)
  })

  it('exports collapseCreateWindowToRunningApp for run and view-app', () => {
    const nav = readFileSync(
      join(here, '../../views/studio/view/useStudioCreateNav.tsx'),
      'utf8',
    )
    const floors = readFileSync(
      join(here, '../../views/studio/view/useStudioPlanFloors.tsx'),
      'utf8',
    )
    assert.match(nav, /collapseCreateWindowToRunningApp/)
    assert.match(floors, /openCreateRun\(\)/)
    assert.doesNotMatch(floors, /applyCreatePage\('preview'\)/)
  })

  it('float window treats createPreview.fullscreen as edge-to-edge', () => {
    const float = readFileSync(
      join(here, '../../components/PreviewFloatWindow.tsx'),
      'utf8',
    )
    assert.match(float, /previewFloatFillsHost\(/)
    assert.match(float, /previewFloatSceneCss\(\{\s*fillHost:\s*isFullscreen/)
  })
})
