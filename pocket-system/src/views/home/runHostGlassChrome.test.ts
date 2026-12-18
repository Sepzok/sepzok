import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readStyleBundle } from '../../styles/styleBundle.ts'

// 「清透玻璃」 run-path guard: home → light-app run → capability / port modals → return.
// Locks compound selectors (beat .page-back) and 44px touch row.

const here = dirname(fileURLToPath(import.meta.url))
function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}
function strip(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

const hostChrome = readStyleBundle(join(here, '../../styles/host-chrome.css'))
const shellNav = readStyleBundle(join(here, '../../styles/shell-nav.css'))

const runnerFloatPlate =
  /\.runner-host-exit \.page-back\.runner-host-exit-btn,\s*\n\.runner-host-more \.runner-host-reload-btn\.btn,\s*\n\.runner-host-more \.runner-host-more-btn\.btn\s*\{([^}]+)\}/s

describe('run host glass chrome', () => {
  it('standalone return and chrome actions use compound selectors that beat .page-back', () => {
    const plate = hostChrome.match(runnerFloatPlate)?.[1] ?? ''
    assert.ok(plate.length > 0, 'shared runner float plate block')
    assert.match(plate, /background-color:\s*var\(--glass-ghost-bg\)/)
    assert.match(plate, /border-radius:\s*var\(--glass-radius-pill\)/)
    assert.match(plate, /min-height:\s*44px/)
    assert.match(plate, /height:\s*44px/)
    assert.doesNotMatch(plate, /rgba\(255,\s*255,\s*255/)
    assert.doesNotMatch(plate, /--color-bg-elevated/)
    assert.match(
      hostChrome,
      /\.runner-host-exit \.page-back\.runner-host-exit-btn,\s*\n\.runner-host-more \.runner-host-reload-btn\.btn\s*\{[^}]*min-width:\s*var\(--glass-ghost-min-width\)/s,
    )
    assert.match(
      hostChrome,
      /\.runner-host-more \.runner-host-more-btn\.btn\s*\{[^}]*min-width:\s*44px/s,
    )
    assert.doesNotMatch(
      strip(hostChrome),
      /(?<!\.page-back)\.runner-host-exit-btn\s*\{/,
      'no lone .runner-host-exit-btn plate (page-back would win)',
    )
  })

  it('capability grant rows and port picker targets match the modal glass family', () => {
    assert.match(shellNav, /\.capability-grant-item\s*\{[^}]*background-color:\s*var\(--glass-control-bg\)/s)
    assert.match(shellNav, /\.modal\s*\{[^}]*background-color:\s*var\(--glass-decision-bg\)/s)
    assert.match(shellNav, /\.share-receiver-item\s*\{[^}]*background-color:\s*var\(--glass-control-bg\)/s)
    assert.doesNotMatch(shellNav, /\.share-receiver-item\s*\{[^}]*--color-bg\)/s)
  })

  it('floating run controls keep safe-area offsets', () => {
    assert.match(hostChrome, /\.runner-host-exit\s*\{[^}]*var\(--safe-top\)/s)
    assert.match(hostChrome, /\.runner-host-more\s*\{[^}]*var\(--safe-right\)/s)
  })
})