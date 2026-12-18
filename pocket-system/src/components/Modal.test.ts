import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readStyleBundle } from '../styles/styleBundle.ts'

describe('Modal focus ring clearance', () => {
  it('gives .modal-body padding/negative margin so focus outlines are not clipped by overflow: auto', async () => {
    const nav = readStyleBundle(new URL('../styles/shell-nav.css', import.meta.url))
    const bodyMatch = nav.match(/(?:^|\n)\.modal-body\s*\{([^}]*)\}/)
    assert.ok(bodyMatch, '.modal-body rule must exist in shell-nav.css')
    const body = bodyMatch[1]
    assert.match(body, /overflow:\s*auto/)
    assert.match(body, /padding:\s*4px/)
    assert.match(body, /margin:\s*-4px/)

    const hostDialogMatch = nav.match(
      /\.modal\.host-dialog-modal \.modal-body\s*\{([^}]*)\}/,
    )
    assert.ok(hostDialogMatch, '.modal.host-dialog-modal .modal-body rule must exist')
    assert.match(hostDialogMatch[1], /margin:\s*0/)
  })
})

describe('Short viewport dialogs', () => {
  const nav = readStyleBundle(new URL('../styles/shell-nav.css', import.meta.url))

  it('lets the scrollable body yield space to the header and actions', () => {
    assert.match(nav, /\n\.modal-body\s*\{[^}]*min-height:\s*0;[^}]*overflow:\s*auto/)
    assert.match(nav, /\n\.modal-actions\s*\{[^}]*flex-shrink:\s*0/)
    assert.match(nav, /\.compact-overlays \.user-feedback-actions\s*\{[^}]*display:\s*flex/)
    assert.match(nav, /\.compact-overlays \.user-feedback-actions-row\s*\{[^}]*display:\s*contents/)
  })

  it('keeps long consent text scrollable above the actions', () => {
    for (const [file, prefix] of [['settings-auth', 'login-consent'], ['legal-prompt', 'legal-prompt']]) {
      const css = readStyleBundle(new URL(`../styles/${file}.css`, import.meta.url))
      assert.match(css, new RegExp(`\\.${prefix}-body\\s*\\{[^}]*min-height: 0;[^}]*overflow: auto`))
      assert.match(css, new RegExp(`\\.${prefix}-actions\\s*\\{[^}]*flex: none`))
    }
  })
})
