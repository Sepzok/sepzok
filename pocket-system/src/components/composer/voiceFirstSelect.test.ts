import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('voice-first composer selection chrome', () => {
  it('does not reserve a live mic meter in the hold button', () => {
    const tsx = readFileSync(join(here, '../VoiceFirstComposer.tsx'), 'utf8')
    const css = readFileSync(join(here, 'voice-first-composer.css'), 'utf8')
    assert.doesNotMatch(tsx, /LiveMicMeter/)
    assert.doesNotMatch(css, /live-mic-meter/)
    assert.match(tsx, /VoiceActivityBars/)
    assert.match(css, /\.voice-activity-bars/)
    assert.match(tsx, /showBars=\{false\}/)
    assert.doesNotMatch(
      css,
      /\.voice-activity-bar[^{]*\{[^}]*animation:[^}]*infinite/,
    )
  })

  it('blocks system text selection on the box, send, and field', () => {
    const css = readFileSync(join(here, 'voice-first-composer.css'), 'utf8')
    assert.match(
      css,
      /\.voice-first-composer-box \{[\s\S]*?-webkit-touch-callout:\s*none;[\s\S]*?user-select:\s*none;/,
    )
    assert.match(
      css,
      /\.studio-composer-send \{[\s\S]*?-webkit-touch-callout:\s*none;[\s\S]*?user-select:\s*none;/,
    )
    assert.match(
      css,
      /\.field-textarea \{[\s\S]*?-webkit-touch-callout:\s*none;[\s\S]*?user-select:\s*none;/,
    )
  })
})
