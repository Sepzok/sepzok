import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('settings-enter-perf script', () => {
  it('ships a durable emulator harness and probe measure', () => {
    const script = readFileSync(join(here, 'settings-enter-perf.mjs'), 'utf8')
    const probe = readFileSync(
      join(here, '../src/lib/hostProbe.ts'),
      'utf8',
    )
    const settings = readFileSync(
      join(here, '../src/views/SettingsView.tsx'),
      'utf8',
    )
    const pkg = readFileSync(join(here, '../package.json'), 'utf8')
    assert.match(script, /measureSettingsEnter/)
    assert.match(script, /tnd\/staging\/settings-enter\/preview/)
    assert.match(script, /startScreencastWebm/)
    assert.match(script, /排好（enterSheetPainted）/)
    assert.match(script, /bodyReadyDuringEnter/)
    // Recording must eval on the screencast session (second CDP steals frames).
    assert.match(script, /session\.eval/)
    assert.match(script, /same\* CDP session|steals the WebView/)
    assert.doesNotMatch(script, /runEmu\(\['ready'\]\)/)
    assert.doesNotMatch(script, /\/tmp\//)
    assert.match(script, /await rec\.stop\(\)/)
    assert.match(script, /if \(screencastError\) throw screencastError/)
    assert.match(script, /openLocalPreview/)
    assert.match(pkg, /settings-enter-perf\.test\.mjs/)
    assert.match(probe, /hostProbeMeasureSettingsEnter/)
    assert.match(probe, /bodyReadyDuringEnter/)
    assert.match(probe, /preparingStayedInert/)
    assert.match(probe, /body_after_slide/)
    assert.match(probe, /slideBudgetMs/)
    assert.match(probe, /settings_warm_failed|launcherSurfaceReady\('settings'\)/)
    assert.match(probe, /motion_force_failed/)
    assert.doesNotMatch(probe, /empty\.motionMs\s*=\s*320/)
    assert.match(settings, /inert=\{!paneActive \? true : undefined\}/)
    const discover = readFileSync(
      join(here, '../src/views/DiscoverView.tsx'),
      'utf8',
    )
    assert.match(discover, /inert=\{!paneActive \? true : undefined\}/)
    assert.match(pkg, /emu:settings-enter/)
  })
})
