import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readStyleBundle } from '../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('desktop multi-phone live + screen-off', () => {
  it('compositor mounts live hosts for every slot and screen-off for cold', () => {
    const src = readFileSync(join(here, 'DesktopCompositor.tsx'), 'utf8')
    const css = readFileSync(join(here, 'desktop-compositor.css'), 'utf8')
    assert.match(src, /renderRunSurface/)
    assert.match(src, /DesktopRunPool/)
    assert.match(src, /assignDesktopRunSurfaceTiers/)
    assert.match(src, /mac-desktop-phone-screen-off/)
    assert.match(src, /data-surface-tier/)
    assert.match(src, /bindLiveMount/)
    assert.match(src, /liveMountRefFor/)
    assert.match(src, /liveMountRefCbs/)
    assert.match(src, /bindHomeLive/)
    assert.match(src, /mac-desktop-host-tree-park/)
    assert.match(src, /homeLauncherOpen/)
    assert.match(src, /homePopPhase/)
    assert.match(src, /measureHomePopClosedTransform/)
    assert.match(src, /phone\.offsetWidth/)
    assert.match(src, /pendingFocusRunAfterHomeCloseRef/)
    assert.match(src, /homePopBlocksRunFocus/)
    assert.match(src, /softFocusLatestRun/)
    assert.match(src, /postDshHomeSelectMineApp/)
    assert.match(src, /PencilEditIcon/)
    assert.match(src, /RefreshIcon/)
    assert.match(src, /mac-desktop-chrome-action--icon/)
    assert.match(src, /mac-desktop-edit-/)
    assert.match(src, /mac-desktop-chrome-actions\$\{/)
    assert.match(src, /is-parked/)
    assert.match(
      css,
      /\.mac-desktop-chrome-actions\.is-parked\s*\{[^}]*visibility:\s*hidden/,
    )
    assert.match(
      css,
      /\.mac-desktop-chrome-actions\s*\{[^}]*min-width:\s*58px/,
    )
    assert.match(
      src,
      /closeHomeLauncher[\s\S]*?pendingFocusRunAfterHomeCloseRef\.current = true/,
    )
    assert.doesNotMatch(
      src,
      /const closeHomeLauncher = useCallback\(\(\) => \{[^}]*focusLatestRun\(\)/,
    )
    assert.doesNotMatch(
      src,
      /softFocusLatestRun[\s\S]{0,200}onFocusView\(latest\.view\)/,
    )
    assert.match(src, /mac-desktop-home-launcher/)
    assert.match(src, /mac-desktop-home-launcher--parked/)
    assert.match(src, /mac-desktop-home-launcher--from-icon/)
    assert.match(src, /maxFitDesktopPhoneFrame/)
    assert.match(src, /homePhoneFrame/)
    assert.match(
      src,
      /homeLiveEl\s*\?[\s\S]*createPortal\(children, homeLiveEl\)/,
    )
    assert.match(
      css,
      /\.mac-desktop-phone--home \.apps-icon-grid,\s*\n\.mac-desktop-phone--home \.cloud-home-app-grid\s*\{[^}]*repeat\(4/,
    )
    // Live host stays mounted (visibility park) so open is not an empty frame.
    assert.match(src, /mac-desktop-home-launcher--parked/)
    assert.match(
      css,
      /\.mac-desktop-home-launcher--parked\s*\{[^}]*visibility:\s*hidden/,
    )
    assert.doesNotMatch(
      css,
      /\.mac-desktop-home-launcher--parked\s*\{[^}]*\bdisplay\s*:\s*none\b/,
    )
    // Near dock (left by default); morph closed transform toward Home icon.
    assert.match(
      css,
      /\.mac-desktop-home-launcher\s*\{[^}]*justify-content:\s*flex-start/,
    )
    assert.match(
      css,
      /\.mac-desktop-home-launcher--from-icon \.mac-desktop-home-launcher-phone\s*\{[^}]*--home-pop-closed-transform/,
    )
    assert.match(src, /data-home-pop=\{homePopPhase\}/)
    assert.match(src, /data-shell-tab="home".*launcher-dock-icon-wrap/)
    assert.doesNotMatch(src, /createHomeSlot/)
    assert.match(src, /\.filter\(\(slot\) => slot\.view\.kind === 'run'\)/)
    // Dock Home must not bounce to the focused run slot while on home.
    assert.match(
      src,
      /if \(onHomeSurface\) return[\s\S]*focusSlot\.view\.kind !== 'run'/,
    )
    // Inline ref callbacks change identity every render and loop setLiveMountEpoch.
    assert.doesNotMatch(src, /ref=\{\(el\)\s*=>\s*bindLiveMount\(/)
    assert.doesNotMatch(src, /ref=\{\(el\)\s*=>\s*\{[\s\S]*?bindLiveMount\(/)
    assert.match(src, /ref=\{liveMountRefFor\(slot\.id\)\}/)
    assert.doesNotMatch(
      src,
      /mac-desktop-phone-park">\s*<span>\{slotLabel/,
    )
    assert.match(
      css,
      /\.mac-desktop-slot:not\(\.is-focused\) \.mac-desktop-phone-live \{[^}]*pointer-events:\s*none/,
    )
  })

  it('run pool portals only hot and warm tiers', () => {
    const src = readFileSync(join(here, 'DesktopRunPool.tsx'), 'utf8')
    assert.match(src, /createPortal/)
    assert.match(src, /tier === 'cold'/)
    assert.match(src, /surfaceActive: entry\.tier === 'hot'/)
  })

  it('RunnerFrame splits paint vs bridge with bridgeActive', () => {
    const src = readFileSync(
      join(here, '../components/RunnerFrame.tsx'),
      'utf8',
    )
    assert.match(src, /bridgeActive/)
    assert.match(src, /fullscreen: surface !== 'widget' && bridgeActive/)
    assert.match(src, /type: 'surface'/)
    assert.match(
      src,
      /bridgeActive \? 'foreground' : 'background'/,
    )
  })

  it('RunView gates host ownership with surfaceActive', () => {
    const src = readFileSync(join(here, '../views/RunView.tsx'), 'utf8')
    assert.match(src, /surfaceActive/)
    assert.match(src, /bridgeActive=\{surfaceActive\}/)
    assert.match(src, /syncLightAppInstancePlugin/)
    assert.match(src, /if \(!paneActive \|\| !surfaceActive \|\| !app\) return/)
  })

  it('HostSwipePage parks home for every desktop grid while runs are open', () => {
    const src = readFileSync(join(here, '../app/HostSwipePage.tsx'), 'utf8')
    assert.match(src, /desktopHomeInCompositor/)
    assert.match(src, /desktopOwnsRun/)
    assert.match(src, /isDesktopGridEnabled/)
    assert.doesNotMatch(src, /isDesktopHomePhoneShellEnabled/)
    assert.match(
      src,
      /desktopHomeInCompositor\s*=\s*[\s\S]*?desktopGrid &&/,
    )
  })

  it('home launcher phone paints host wallpaper inside live surface', () => {
    const src = readFileSync(join(here, 'DesktopCompositor.tsx'), 'utf8')
    const css = readFileSync(join(here, 'desktop-compositor.css'), 'utf8')
    assert.match(src, /mac-desktop-phone--home mac-desktop-home-launcher-phone/)
    assert.match(css, /\.mac-desktop-home-launcher/)
    assert.match(
      css,
      /\.mac-desktop-home-launcher-backdrop\s*\{[^}]*background:\s*transparent/,
    )
    assert.doesNotMatch(
      css,
      /\.mac-desktop-home-launcher-backdrop\s*\{[^}]*#0f172a/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\] \.mac-desktop-phone--home \.mac-desktop-phone-live::before[\s\S]*var\(--host-wallpaper\)/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper='default'\] \.mac-desktop-phone--home \.mac-desktop-phone-live::before[\s\S]*var\(--host-wallpaper-fallback\)/,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper='default'\][\s\S]{0,500}radial-gradient\([\s\S]*?110,\s*188,\s*228/,
    )
    // Run phones must not inherit the home wallpaper shell class.
    assert.doesNotMatch(
      src,
      /slot\.view\.kind === 'run'[\s\S]{0,200}mac-desktop-phone--home/,
    )
  })

  it('desktop canvas hydrates high-res soft-prism-desktop instead of 720 phone JPG', () => {
    const src = readFileSync(join(here, 'DesktopCompositor.tsx'), 'utf8')
    const hostCss = readStyleBundle(join(here, '../styles/host-chrome.css'))
    const wallpaper = readFileSync(
      join(here, '../lib/hostWallpaper.ts'),
      'utf8',
    )
    const presets = readFileSync(
      join(here, '../lib/hostWallpaperPresets.ts'),
      'utf8',
    )
    assert.match(src, /hydrateDesktopHostWallpaper/)
    assert.match(wallpaper, /hydrateDesktopHostWallpaper/)
    assert.match(wallpaper, /--host-wallpaper-desktop/)
    assert.match(presets, /soft-prism-desktop\.png/)
    assert.match(
      hostCss,
      /html\.dsh-desktop-embed\[data-host-wallpaper-desktop='1'\]::before[\s\S]*var\(--host-wallpaper-desktop\)/,
    )
    assert.match(
      hostCss,
      /html\.mac-shell\[data-host-wallpaper-desktop='1'\]::before[\s\S]*var\(--host-wallpaper-desktop\)/,
    )
  })
})
