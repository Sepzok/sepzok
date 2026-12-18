import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const component = readFileSync(
  new URL('./FeedbackDiagnosticCodeToast.tsx', import.meta.url),
  'utf8',
)
const css = readFileSync(
  new URL('./feedback-diagnostic-code-dialog.css', import.meta.url),
  'utf8',
)

describe('FeedbackDiagnosticCodeToast', () => {
  it('renders as a modal dialog with backdrop, not a host toast', () => {
    assert.doesNotMatch(component, /HOST_TOAST_CLASS/)
    assert.doesNotMatch(component, /host-toast/)
    assert.match(component, /HostModalBackdrop/)
    assert.match(component, /role="dialog"/)
    assert.match(component, /aria-modal="true"/)
    assert.doesNotMatch(component, /HOST_TOAST_AUTO_DISMISS_MS/)
  })

  it('keeps the diagnostic code on one line in a dedicated monospace surface', () => {
    assert.match(component, /feedback-diagnostic-dialog-code/)
    assert.match(css, /\.feedback-diagnostic-dialog-code[\s\S]*white-space:\s*nowrap/)
    assert.match(css, /var\(--glass-ink\)/)
    assert.match(css, /var\(--glass-ink-muted\)/)
    assert.match(css, /var\(--glass-control-bg\)/)
  })

  it('surfaces copy and close controls with product i18n keys', () => {
    assert.match(component, /settings\.userFeedback\.diagnosticCode\.copy/)
    assert.match(component, /settings\.userFeedback\.diagnosticCode\.hint/)
    assert.match(component, /chrome\.common\.close/)
  })
})