import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  createRunUnderlayContainerKey,
  createRunUnderlayInert,
  createRunUnderlayPeekFrozen,
  isCreateRunUnderlayReady,
  shouldUseCreateRunUnderlay,
} from './createUnderlayRun.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('createUnderlayRun', () => {
  it('shouldUseCreateRunUnderlay keeps live underlay for im/fullscreen, not framed', () => {
    assert.equal(
      shouldUseCreateRunUnderlay({
        showCreateGuide: true,
        previewStack: 'im',
      }),
      true,
    )
    assert.equal(
      shouldUseCreateRunUnderlay({
        showCreateGuide: true,
        previewStack: 'off',
      }),
      true,
    )
    assert.equal(
      shouldUseCreateRunUnderlay({
        showCreateGuide: true,
        previewStack: 'fullscreen',
      }),
      true,
    )
    assert.equal(
      shouldUseCreateRunUnderlay({
        showCreateGuide: true,
        previewStack: 'framed',
      }),
      false,
    )
    assert.equal(
      shouldUseCreateRunUnderlay({
        showCreateGuide: false,
        previewStack: 'im',
      }),
      false,
    )
  })

  it('isCreateRunUnderlayReady follows layout and latch', () => {
    assert.equal(
      isCreateRunUnderlayReady({ files: {}, previewUsableLatch: false }),
      false,
    )
    assert.equal(
      isCreateRunUnderlayReady({ files: {}, previewUsableLatch: true }),
      true,
    )
    assert.equal(
      isCreateRunUnderlayReady({
        files: { 'index.html': '<html><body>ok</body></html>' },
        previewUsableLatch: false,
      }),
      true,
    )
  })

  it('createRunUnderlayPeekFrozen matches inert for sheet vs fullscreen', () => {
    assert.equal(
      createRunUnderlayPeekFrozen({
        showCreateSheet: true,
        previewStack: 'im',
      }),
      true,
    )
    assert.equal(
      createRunUnderlayPeekFrozen({
        showCreateSheet: true,
        previewStack: 'fullscreen',
      }),
      false,
    )
  })

  it('createRunUnderlayInert tracks peek vs fullscreen run', () => {
    assert.equal(
      createRunUnderlayInert({ showCreateSheet: true, previewStack: 'im' }),
      true,
    )
    assert.equal(
      createRunUnderlayInert({
        showCreateSheet: true,
        previewStack: 'fullscreen',
      }),
      false,
    )
    assert.equal(
      createRunUnderlayInert({ showCreateSheet: false, previewStack: 'im' }),
      false,
    )
  })

  it('createRunUnderlayContainerKey stays stable for hot updates', () => {
    const a = createRunUnderlayContainerKey('app-1')
    const b = createRunUnderlayContainerKey('app-1')
    const other = createRunUnderlayContainerKey('app-2')
    assert.equal(a, b)
    assert.notEqual(a, other)
    assert.match(a, /^create-run-underlay:/)
  })
})

describe('create underlay wiring (source)', () => {
  it('StudioCreateUnderlayRun mounts live run with stable key and inert', () => {
    const stage = readFileSync(
      join(here, '../../views/studio/view/useStudioPreviewStage.tsx'),
      'utf8',
    )
    const underlay = readFileSync(
      join(here, '../../views/studio/view/StudioCreateUnderlayRun.tsx'),
      'utf8',
    )
    assert.match(stage, /StudioCreateUnderlayRun/)
    assert.match(stage, /shouldUseCreateRunUnderlay/)
    assert.match(stage, /files=\{livePreviewFiles\}/)
    assert.doesNotMatch(stage, /files=\{previewMap\}/)
    assert.match(stage, /entry=\{previewEntry \|\| app\.entry/)
    assert.doesNotMatch(stage, /files=\{app\.files\}/)
    assert.match(underlay, /createRunUnderlayContainerKey/)
    assert.match(underlay, /runnerBridgeActive/)
    assert.match(underlay, /storageMode="live"/)
    assert.match(underlay, /inert=\{inert/)
    assert.match(underlay, /previewStack/)
    assert.match(underlay, /hostWritesFrozen=\{peekFrozen\}/)
    assert.match(underlay, /runnerBridgeActive=\{!peekFrozen\}/)
    assert.match(underlay, /createPreview=\{createPreview\}/)
    assert.match(underlay, /runnerSuppressed=\{!runReady\}/)
    assert.match(stage, /studioAgentPreviewHide/)
    const preview = readFileSync(
      join(here, '../../views/studio/view/useStudioPreview.ts'),
      'utf8',
    )
    assert.match(preview, /const livePreviewFiles = previewFiles \|\| app\.files/)
    assert.match(
      preview,
      /const previewMap = isolatePreview \? \{\} : livePreviewFiles/,
    )
  })
  it('underlay scene renders in the base layer, not in the sheet preview pane', () => {
    const underlay = readFileSync(
      join(here, '../../views/studio/view/StudioCreateUnderlayRun.tsx'),
      'utf8',
    )
    const frame = readFileSync(join(here, '../../components/PreviewFrame.tsx'), 'utf8')
    const float = readFileSync(
      join(here, '../../components/PreviewFloatWindow.tsx'),
      'utf8',
    )
    // Portaled into the pane, the scene is zero-sized while the sheet covers it
    // and the base layer behind the scrim is empty.
    assert.match(underlay, /\binlineScene\b/)
    assert.match(frame, /inlineScene=\{inlineScene\}/)
    assert.match(float, /createIm && !overlayPreview && !inlineScene/)
  })
  it('the preview page keeps the phone inside the sheet and fits it to the face', () => {
    const underlay = readFileSync(
      join(here, '../../views/studio/view/StudioCreateUnderlayRun.tsx'),
      'utf8',
    )
    const css = readFileSync(join(here, '../../light-app/light-app.css'), 'utf8')
    // The base layer only hosts the scene while the preview page is not open;
    // on the preview page the device frame is portaled into the sheet pane.
    assert.match(underlay, /inlineScene=\{!sceneInSheet\}/)
    assert.match(underlay, /previewPageOpen && previewStack !== "fullscreen"/)
    const sheet = readFileSync(
      join(here, '../../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    assert.match(sheet, /setCreatePreviewPageOpen\(page === 'preview'\)/)
    // A fixed min-height on the face pushed the pane taller than the face and
    // clipped the phone instead of scaling it.
    const body = css.match(/\.studio-create-preview-modal-body\s*\{[^}]*\}/)?.[0] ?? ''
    assert.match(body, /min-height:\s*0/)
    assert.doesNotMatch(css, /studio-create-preview-modal-body[^{]*\{[^}]*min-height:\s*min\(52vh/)
    // Leaving the process face must not wipe the preview face portal target.
    const pager = readFileSync(
      join(here, '../../views/studio/CreateSurfacePager.tsx'),
      'utf8',
    )
    const floatApi = readFileSync(join(here, './previewFloat.ts'), 'utf8')
    assert.match(pager, /unregisterCreatePreviewPane\(el\)/)
    assert.match(floatApi, /createPreviewPaneStack/)
    assert.doesNotMatch(pager, /registerCreatePreviewPane\(null\)/)
  })
})