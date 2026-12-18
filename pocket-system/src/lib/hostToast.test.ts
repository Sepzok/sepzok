import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  HOST_TOAST_AUTO_DISMISS_MS,
  HOST_TOAST_CLASS,
  HOST_TOAST_ERROR_AUTO_DISMISS_MS,
  HOST_TOAST_ERROR_CLASS,
  HOST_TOAST_OVER_APP_CLASS,
} from './hostToast.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

describe('host toast', () => {
  it('auto-dismisses quickly and uses fixed overlay class', () => {
    assert.equal(HOST_TOAST_CLASS, 'host-toast')
    assert.equal(HOST_TOAST_ERROR_CLASS, 'is-error')
    assert.equal(HOST_TOAST_OVER_APP_CLASS, 'is-over-app')
    assert.equal(HOST_TOAST_AUTO_DISMISS_MS, 2500)
  })

  it('CSS pins host-toast as fixed overlay (no document flow)', () => {
    const cssPath = join(
      dirname(fileURLToPath(import.meta.url)),
      '..',
      'styles',
      'shell-nav.css',
    )
    const css = readStyleBundle(cssPath)
    const blockStart = css.indexOf('.host-toast {')
    assert.ok(blockStart >= 0, 'missing .host-toast rule')
    const blockEnd = css.indexOf('\n}', blockStart)
    const block = css.slice(blockStart, blockEnd)
    assert.match(block, /position:\s*fixed/)
    assert.match(block, /pointer-events:\s*none/)
    assert.match(block, /bottom:\s*var\(--overlay-bottom\)/)
    assert.doesNotMatch(block, /margin-bottom/)
    const chipStart = css.indexOf('.screenshot-feedback-chip {')
    assert.ok(chipStart >= 0, 'missing screenshot chip')
    const chip = css.slice(chipStart, css.indexOf('\n}', chipStart))
    assert.match(chip, /bottom:\s*var\(--overlay-bottom\)/)
    const chrome = readStyleBundle(join(dirname(fileURLToPath(import.meta.url)), '..', 'styles', 'host-chrome.css'))
    assert.match(
      chrome,
      /--overlay-bottom:\s*calc\(var\(--bottom-nav-h\) \+ var\(--safe-bottom\) \+ var\(--space-3\)\)/,
    )
    assert.match(css, /\.host-toast\.is-error\s*\{/)
    const overStart = css.indexOf('.host-toast.is-over-app {')
    assert.ok(overStart >= 0, 'missing .host-toast.is-over-app rule')
    const overEnd = css.indexOf('\n}', overStart)
    const over = css.slice(overStart, overEnd)
    assert.match(over, /z-index:\s*91/)
  })

  it('error toast stays readable longer and uses a dot, not an icon badge', () => {
    assert.ok(HOST_TOAST_ERROR_AUTO_DISMISS_MS > HOST_TOAST_AUTO_DISMISS_MS)
    const css = readStyleBundle(join(dirname(fileURLToPath(import.meta.url)), '..', 'styles', 'shell-nav.css'))
    const start = css.indexOf('.host-toast.is-error::before {')
    assert.ok(start >= 0, 'missing error status dot rule')
    const block = css.slice(start, css.indexOf('\n}', start))
    assert.match(block, /border-radius:\s*50%/)
    assert.doesNotMatch(block, /content:\s*['"][!！]/)
    const toastBlock = css.slice(css.indexOf('.host-toast {'), css.indexOf('\n}', css.indexOf('.host-toast {')))
    assert.doesNotMatch(toastBlock, /background:\s*var\(--color-danger\)/)
  })

  it('confirm/alert dialog uses the centered host-dialog card', () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '..', 'components', 'HostDialogHost.tsx'),
      'utf8',
    )
    assert.match(src, /className="decision-surface host-dialog-modal"/)
    const css = readStyleBundle(join(dirname(fileURLToPath(import.meta.url)), '..', 'styles', 'shell-nav.css'))
    const start = css.indexOf('.modal.host-dialog-modal {')
    assert.ok(start >= 0, 'missing host-dialog-modal rule')
    const block = css.slice(start, css.indexOf('\n}', start))
    assert.match(block, /border-radius:\s*var\(--glass-radius-card\)/)
    assert.match(block, /text-align:\s*center/)
  })

  it('HostToast applies the over-app class when requested', () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '..', 'components', 'HostToast.tsx'),
      'utf8',
    )
    assert.match(src, /overApp \? HOST_TOAST_OVER_APP_CLASS/)
  })
})
