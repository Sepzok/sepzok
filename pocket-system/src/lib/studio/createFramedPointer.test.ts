import { readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('create framed preview pointer events', () => {
  it('keeps create work on one stage instead of a peer pager', () => {
    const css = readStudioCss()
    const view = readStudioViewSource()
    const sheet = readFileSync(
      join(here, '../../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    const stage = readFileSync(
      join(here, '../../views/studio/CreateSurfacePager.tsx'),
      'utf8',
    )
    assert.match(css, /\.studio-create-stage \{/)
    assert.match(css, /\.studio-create-stage \{[\s\S]*?overflow:\s*hidden/)
    assert.doesNotMatch(css, /\.studio-create-pager \{/)
    assert.doesNotMatch(css, /scroll-snap-type:\s*x mandatory/)
    assert.doesNotMatch(css, /\.studio-create-chat-cover \{/)
    assert.doesNotMatch(
      css,
      /\.studio\.is-create-preview-framed \.studio-create-plan-floor \{/,
    )
    assert.match(stage, /data-testid="create-work-stage"/)
    assert.match(stage, /data-testid="create-preview-pane"/)
    assert.match(stage, /data-testid="create-preview-version"/)
    assert.match(stage, /versionLabel/)
    const floors = readFileSync(
      join(here, '../../views/studio/view/useStudioPlanFloors.tsx'),
      'utf8',
    )
    assert.match(floors, /versionLabel=\{tr\('studio\.createPlan\.editionNth'/)
    assert.match(floors, /createPlanEdition\(app\.createPlan\)/)
    assert.doesNotMatch(sheet, /versionLabel/)
    assert.match(
      css,
      /\.studio-create-preview-pane > \.studio-create-preview-version \{[\s\S]*?position:\s*absolute/,
    )
    assert.match(
      css,
      /\.studio-create-preview-pane > \.studio-create-preview-version \{[\s\S]*?pointer-events:\s*none/,
    )
    assert.doesNotMatch(stage, /create-surface-pager/)
    assert.doesNotMatch(stage, /createPagerSurfaceAfterRelease/)
    assert.doesNotMatch(stage, /setPointerCapture/)
    assert.match(sheet, /CreateWorkStage/)
    assert.doesNotMatch(sheet, /studio-create-chat-cover/)
    assert.match(view, /previewCoversList = createStageShowsWork\(occupancy\)/)
    assert.match(css, /\.studio-create-sheet-foot \{[\s\S]*?z-index:\s*7;/)
    assert.doesNotMatch(view, /data-testid="create-preview-commands"/)
    assert.doesNotMatch(view, /data-testid="create-preview-open-app"/)
    assert.doesNotMatch(sheet, /data-testid="create-use"/)
    assert.doesNotMatch(view, /create-preview-collapse/)
    assert.match(view, /studio\.menu\.packApk/)
    assert.match(view, /PackLightAppApkModal/)
    assert.match(view, /id: 'packApk'/)
    assert.match(view, /PROMPT_ACTION_PACK_APK/)
    assert.match(view, /withRevealedOnLauncher/)
  })
})
