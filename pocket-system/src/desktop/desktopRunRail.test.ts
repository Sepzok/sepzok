import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('mac desktop running-apps rail', () => {
  it('compositor mounts a right rail from run slots, not only run-grid stage', () => {
    const src = readFileSync(join(here, 'DesktopCompositor.tsx'), 'utf8')
    assert.match(src, /DesktopRunRail/)
    assert.match(src, /mac-desktop--has-run-rail/)
    assert.match(src, /data-run-rail/)
    assert.match(src, /activateRunSlot/)
    assert.match(src, /phoneGridActive \? focusId : ''/)
    assert.match(src, /const hasRunRail = runSlots\.length > 0/)
    assert.match(src, /isDesktopHomePhoneShellEnabled/)
    assert.match(src, /onHomeSurface/)
    assert.match(src, /homeLauncherOpen/)
    assert.match(src, /homeDismissed/)
  })

  it('rail reuses launcher-dock glass stack and exposes stable testids', () => {
    const rail = readFileSync(join(here, 'DesktopRunRail.tsx'), 'utf8')
    assert.match(rail, /data-testid="mac-desktop-run-rail"/)
    assert.match(rail, /mac-desktop-run-rail-\$\{appId\}/)
    assert.match(rail, /AppIconBadge/)
    assert.match(rail, /forceGlass/)
    assert.match(rail, /chrome\.desktop\.runningApps/)
    assert.match(rail, /aria-current/)
  })

  it('css places run rail to the right of stage for left/bottom/right docks', () => {
    const css = readFileSync(join(here, 'desktop-compositor.css'), 'utf8')
    assert.match(
      css,
      /\.mac-desktop--dock-left\.mac-desktop--has-run-rail \{[^}]*grid-template-columns:\s*auto minmax\(0, 1fr\) auto/,
    )
    assert.match(
      css,
      /\.mac-desktop--dock-right\.mac-desktop--has-run-rail \{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) auto auto/,
    )
    assert.match(
      css,
      /\.mac-desktop--dock-left\.mac-desktop--has-run-rail \.mac-desktop-run-rail-slot \{[^}]*grid-column:\s*3/,
    )
    assert.match(
      css,
      /\.mac-desktop--dock-right\.mac-desktop--has-run-rail \.mac-desktop-run-rail-slot \{[^}]*grid-column:\s*2/,
    )
    assert.match(
      css,
      /\.mac-desktop--dock-bottom\.mac-desktop--has-run-rail \.mac-desktop-run-rail-slot \{[^}]*grid-column:\s*2/,
    )
    assert.match(css, /\.mac-desktop-run-rail\.launcher-dock \{/)
    assert.match(css, /flex-direction:\s*column/)
    assert.match(
      css,
      /\.mac-desktop-run-rail-slot\.is-focused \.launcher-dock-icon-wrap::after/,
    )
    assert.doesNotMatch(
      css,
      /\.mac-desktop-run-rail-slot\.is-focused \{[^}]*background:/,
    )
    assert.doesNotMatch(
      css,
      /\.mac-desktop-run-rail-slot\.is-focused \.launcher-dock-icon-wrap \{[^}]*outline:/,
    )
  })
})
