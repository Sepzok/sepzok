import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('studio-enter-perf script', () => {
  it('ships a durable emulator harness and probe measure', () => {
    const script = readFileSync(join(here, 'studio-enter-perf.mjs'), 'utf8')
    const probe = readFileSync(
      join(here, '../src/lib/hostProbe.ts'),
      'utf8',
    )
    const host = readFileSync(
      join(here, '../src/views/studio/pieces/StudioSessionHost.tsx'),
      'utf8',
    )
    const pkg = readFileSync(join(here, '../package.json'), 'utf8')
    assert.match(script, /measureStudioEnter/)
    assert.match(script, /tnd\/staging\/studio-enter\/preview/)
    assert.match(script, /startScreencastWebm/)
    assert.match(script, /排好/)
    assert.match(script, /chromeReadyDuringEnter|bodyReadyWithinSlide/)
    assert.match(script, /is-entering/)
    // Recording must eval on the screencast session (second CDP steals frames).
    assert.match(script, /session\.eval/)
    assert.match(script, /same\* CDP session|steals the WebView/)
    assert.doesNotMatch(script, /runEmu\(\['ready'\]\)/)
    assert.doesNotMatch(script, /\/tmp\//)
    assert.match(script, /await rec\.stop\(\)/)
    assert.match(script, /if \(screencastError\) throw screencastError/)
    assert.match(script, /openLocalPreview/)
    assert.match(pkg, /studio-enter-perf\.test\.mjs/)
    assert.match(probe, /hostProbeMeasureStudioEnter/)
    assert.match(probe, /chromeReadyDuringEnter/)
    assert.match(probe, /bodyReadyWithinSlide/)
    assert.match(probe, /preparingStayedInert/)
    assert.match(probe, /body_after_slide/)
    assert.match(probe, /slideBudgetMs/)
    assert.match(probe, /studio_warm_failed/)
    assert.match(probe, /studio_release_timeout/)
    assert.match(probe, /STUDIO_SURFACE_TRANSITION_MS/)
    assert.match(host, /studioSurfaceShowBootCover/)
    assert.match(host, /hostInert/)
    assert.match(host, /motionPhase === 'entering'/)
    assert.match(host, /parkMode === 'offscreen'/)
    assert.match(host, /页面打开失败/)
    assert.match(pkg, /emu:studio-enter/)
  })
})
