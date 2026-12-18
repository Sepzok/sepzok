import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))
const studio = readStudioCss()
const chat = readFileSync(join(here, '../../styles/chat.css'), 'utf8')
const host = readStyleBundle(join(here, '../../styles/host-chrome.css'))

function block(css: string, selector: string): string {
  // Class end boundary so `.bubble` does not steal `.bubble-ask`.
  // Allow `.foo, .bar { … }` grouped rules. Prefer the rule that sets color
  // when several same-selector blocks exist (e.g. `.bubble` spacing vs paint).
  const re = new RegExp(
    `${selector}(?![\\w-])(?:\\s*,[^{]*)?\\s*\\{[^}]*\\}`,
    'g',
  )
  const hits = [...css.matchAll(re)].map((m) => m[0])
  assert.ok(hits.length, `missing ${selector}`)
  return hits.find((h) => /color\s*:/.test(h)) ?? hits[hits.length - 1]!
}

describe('studio dialog contrast follows paired tokens', () => {
  it('paints ask/continue on host panel tokens, not leftover light surfaces', () => {
    const bubble = block(chat, '\\.bubble')
    const ask = block(studio, '\\.bubble-ask')
    const bar = block(studio, '\\.studio-continue-bar')
    const hint = block(studio, '\\.studio-continue-hint')
    const dismiss = block(studio, '\\.studio-ask-dismiss')
    const dismissHover = block(studio, '\\.studio-ask-dismiss:hover')

    assert.match(bubble, /color:\s*var\(--color-text\)/)
    assert.match(ask, /var\(--color-accent\)/)
    assert.match(ask, /var\(--color-bg-panel\)/)
    assert.match(ask, /color:\s*var\(--color-text\)/)
    assert.match(bar, /var\(--color-accent\)/)
    assert.match(bar, /var\(--color-bg-panel\)/)
    assert.match(bar, /color:\s*var\(--color-text\)/)
    assert.match(hint, /color:\s*var\(--color-text\)/)
    assert.match(dismiss, /color:\s*var\(--color-text\)/)
    assert.match(dismissHover, /color:\s*var\(--color-accent\)/)

    const dialogPaint = [bubble, ask, bar, hint, dismiss, dismissHover].join('\n')
    assert.doesNotMatch(dialogPaint, /var\(--surface/)
    assert.doesNotMatch(dialogPaint, /var\(--fg/)
    assert.doesNotMatch(dialogPaint, /var\(--muted/)
    assert.doesNotMatch(dialogPaint, /var\(--accent,/)
    assert.doesNotMatch(dialogPaint, /var\(--color-surface/)
  })

  it('keeps appearance tokens paired when the skin flips', () => {
    assert.match(host, /\[data-appearance='dark'\]\s*\{[^}]*--color-text:\s*#f5f5f7/)
    assert.match(host, /\[data-skin='hum'\]\s*\{[^}]*--color-text:\s*#191919/)
    assert.match(host, /\[data-skin='hum'\]\s*\{[^}]*--color-accent:\s*#191919/)
    assert.match(host, /\[data-skin='plain'\]\s*\{[^}]*--color-accent:\s*#8d5a32/)
    assert.match(host, /\[data-skin='plain'\]\s*\{[^}]*--color-logo:\s*#8d5a32/)
    assert.match(host, /\[data-skin='plain'\]\s*\{[^}]*--color-text:\s*#000000/)
    assert.match(host, /\[data-skin='plain-dark'\]\s*\{[^}]*--color-accent:\s*#e4b483/)
    assert.match(host, /\[data-skin='cobalt'\]\s*\{[^}]*--color-accent:\s*#3b82f6/)
    assert.match(host, /\[data-skin='cobalt'\]\s*\{[^}]*--color-accent-dim:\s*#1e40af/)
    assert.match(host, /\[data-skin='cobalt-dark'\]\s*\{[^}]*--color-accent:\s*#60a5fa/)
  })
})
