import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

function readRel(...parts: string[]) {
  return readFileSync(join(here, ...parts), 'utf8')
}

describe('isolate mode runners', () => {
  it('dispatch has no page runner', () => {
    const src = readRel('runners/dispatch.ts')
    assert.doesNotMatch(src, /isPageHarnessPack/)
    assert.doesNotMatch(src, /runPageAgent/)
    assert.match(src, /isMinicpmHarnessPack/)
    // 328ddf07a: retired official packs (MiniCPM, draw, skin, scene, play, p3d) are rejected here.
    assert.match(src, /官方包已去掉/)
    const runner = readRel('runners/minicpm.ts')
    assert.doesNotMatch(runner, /forceDisableThinking: true/)
    assert.doesNotMatch(runner, /PAGE_AGENT_SYSTEM_PROMPT/)
    assert.match(runner, /minicpmOnDevice: true/)
    assert.match(runner, /onDeviceRamKnown: ramMb > 0/)
    assert.match(runner, /minicpmWorkHint/)
    assert.match(runner, /minicpm2bWorkHint/)
    assert.match(runner, /stripGuideConstraintTail/)
    assert.doesNotMatch(runner, /workHint: appWorkHint/)
  })

  it('app runner does not import a page system prompt', () => {
    const src = readRel('runners/app.ts')
    assert.doesNotMatch(src, /PAGE_AGENT_SYSTEM_PROMPT/)
    assert.doesNotMatch(src, /pageAgent/)
  })

  it('kernel has no surface-name prompt switch', () => {
    const src = readRel('kernel/runToolLoop.ts')
    assert.doesNotMatch(src, /pageMode/)
    assert.doesNotMatch(src, /做一页/)
    assert.doesNotMatch(src, /PAGE_AGENT_SYSTEM_PROMPT/)
    assert.doesNotMatch(src, /AGENT_SYSTEM_PROMPT/)
  })

  it('AppStudioView / StudioView does not import page-studio copy keys', () => {
    const src = readStudioViewSource()
    assert.doesNotMatch(src, /studio\.page\./)
    assert.doesNotMatch(src, /CreateGuideExamplePicker/)
    assert.match(src, /resolvePackForStudioChrome/)
  })

  it('AppRouter does not mount a page studio view', () => {
    const router = readRel('../../app/AppRouter.tsx')
    const surface = readRel('../../views/studio/StudioSurfaceView.tsx')
    assert.match(router, /StudioSurfaceView/)
    assert.doesNotMatch(router, /<StudioView/)
    assert.doesNotMatch(surface, /PageStudioView/)
    assert.doesNotMatch(surface, /isPageStudioApp/)
    assert.match(surface, /AppStudioView/)
    assert.doesNotMatch(surface, /SkinStudioView/)
    assert.doesNotMatch(surface, /SceneStudioView/)
    assert.doesNotMatch(surface, /skinReady/)
    assert.doesNotMatch(surface, /if \(!skinReady\) return null/)
  })
})
