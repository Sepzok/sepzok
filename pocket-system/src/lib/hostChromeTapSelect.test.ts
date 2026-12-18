import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readStyleBundle } from '../styles/styleBundle.ts'

const chrome = readStyleBundle(join(dirname(fileURLToPath(import.meta.url)), '../styles/host-chrome.css'))

describe('host chrome tap / long-press selection', () => {
  it('kills tap highlight on html, body', () => {
    assert.match(
      chrome,
      /html,\s*body\s*\{[\s\S]*?-webkit-tap-highlight-color:\s*transparent;/,
    )
  })

  it('disables selection on chrome controls', () => {
    assert.match(
      chrome,
      /button,\s*a,\s*\[role='button'\],\s*\[role='tab'\],\s*summary,\s*label\s*\{[\s\S]*?-webkit-user-select:\s*none;[\s\S]*?user-select:\s*none;[\s\S]*?-webkit-touch-callout:\s*none;/,
    )
  })

  it('disables default selection on installed mobile shells', () => {
    assert.match(
      chrome,
      /html\.android-shell,\s*html\.ios-shell\s*\{[\s\S]*?-webkit-user-select:\s*none;[\s\S]*?user-select:\s*none;[\s\S]*?-webkit-touch-callout:\s*none;/,
    )
  })

  it('disables default selection on coarse-pointer mobile web', () => {
    assert.match(
      chrome,
      /@media\s*\(hover:\s*none\)\s*and\s*\(pointer:\s*coarse\)\s*\{[\s\S]*?html\s*\{[\s\S]*?-webkit-user-select:\s*none;[\s\S]*?user-select:\s*none;[\s\S]*?-webkit-touch-callout:\s*none;/,
    )
  })

  it('reopens selection only on the copy allowlist', () => {
    assert.match(
      chrome,
      /input,\s*textarea,\s*\[contenteditable='true'\],\s*\[data-copyable\],\s*pre,\s*\.pair-code,\s*\.linked-home-sheet-local-code,\s*\.linked-home-peer-code,\s*\.mine-lan-code,\s*\.help-article,\s*\.help-article a,\s*\.studio-create-plan-archive-modal,\s*\[data-copyable\] a\s*\{[\s\S]*?-webkit-user-select:\s*text;[\s\S]*?user-select:\s*text;[\s\S]*?-webkit-touch-callout:\s*default;/,
    )
  })

  it('does not reopen selection for chat bubbles by default', () => {
    assert.doesNotMatch(
      chrome,
      /user-select:\s*text[\s\S]*\.bubble-body|,\s*\.bubble-body[\s\S]*user-select:\s*text/,
    )
  })
})
