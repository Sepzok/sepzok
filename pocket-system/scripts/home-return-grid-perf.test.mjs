import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('home-return-grid-perf script', () => {
  it('ships a durable emulator harness and probe measure', () => {
    const script = readFileSync(join(here, 'home-return-grid-perf.mjs'), 'utf8')
    const probe = readFileSync(
      join(here, '../src/lib/hostProbe.ts'),
      'utf8',
    )
    const pkg = readFileSync(join(here, '../package.json'), 'utf8')
    assert.match(script, /measureHomeReturnGrid/)
    assert.match(script, /tnd\/staging\/home-return-grid\/preview/)
    assert.match(script, /startScreencastWebm/)
    assert.match(script, /排好（shell-pager-preparing）/)
    assert.match(script, /gridReadyDuringExit/)
    // Recording must eval on the screencast session (second CDP steals frames).
    assert.match(script, /session\.eval/)
    assert.match(script, /same\* CDP session|steals the WebView/)
    assert.doesNotMatch(script, /runEmu\(\['ready'\]\)/)
    assert.doesNotMatch(script, /\/tmp\//)
    // Screencast stop failure must fail the harness (not warn-and-exit-0).
    assert.match(script, /await rec\.stop\(\)/)
    assert.match(script, /if \(screencastError\) throw screencastError/)
    assert.match(script, /openLocalPreview/)
    assert.match(pkg, /home-return-grid-perf\.test\.mjs/)
    assert.match(probe, /hostProbeMeasureHomeReturnGrid/)
    assert.match(probe, /gridReadyDuringExit/)
    assert.match(probe, /preparingStayedInert/)
    assert.match(probe, /contentVisibility === 'visible'/)
    assert.match(probe, /motion_force_failed/)
    assert.doesNotMatch(probe, /empty\.motionMs\s*=\s*320/)
    assert.match(pkg, /emu:home-return-grid/)
  })
})
