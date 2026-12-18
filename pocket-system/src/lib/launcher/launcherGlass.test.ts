import { readComponentsCss, readLibraryCss } from '../../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readInUseHomeViewSource } from '../../views/home/readInUseHomeViewSource.mjs'
import { describe, it } from 'node:test'
import { LAUNCHER_DOCK_SLOTS } from './dockSlots.ts'
import { renderAppIconSvg } from '../appIcons/catalog.ts'
import { launcherIconSurface } from '../appIcons/iconFile.ts'
import {
  resolveGlassGlyphColor,
  resolveIconPaintColor,
} from '../appIcons/listBitmap.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { readStyleBundle } from '../../styles/styleBundle.ts'

const here = dirname(fileURLToPath(import.meta.url))

setLocaleForTests('zh-CN')

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('launcher glass on wallpaper', () => {
  it('dock fill uses rgba + paint vars (flat thick / ok thin), not color-mix-only', () => {
    const css = readStyleBundle(join(here, '../../styles/shell-nav.css'))
    const tokens = readComponentsCss()
    assert.match(tokens, /--host-dock-glass-alpha:\s*0\.88/)
    assert.match(tokens, /--host-dock-glass-pct:\s*88%/)
    assert.match(
      tokens,
      /html\[data-backdrop-paint='ok'\]\s*\{[^}]*--host-dock-glass-alpha:\s*0\.22/s,
    )
    assert.match(
      tokens,
      /html\[data-backdrop-paint='ok'\]\s*\{[^}]*--host-dock-glass-pct:\s*22%/s,
    )
    assert.match(
      css,
      /\.launcher-dock\s*\{[^}]*background-color:\s*rgba\(248,\s*250,\s*252,\s*var\(--host-dock-glass-alpha\)\)/s,
    )
    assert.match(
      css,
      /\.launcher-dock\s*\{[^}]*#f8fafc var\(--host-dock-glass-pct\)/s,
    )
    // Blur sits on a ::before layer. The dock holds menu panels with their own
    // backdrop-filter; a filter on the dock itself makes it a Backdrop Root
    // and those menus would only blur the dock's own plate (no frosting).
    assert.match(
      css,
      /html\[data-backdrop-paint='ok'\] \.launcher-dock::before\s*\{[^}]*backdrop-filter:\s*blur\(28px\) saturate\(1\.5\)/s,
    )
    assert.doesNotMatch(css, /\.launcher-dock\s*\{[^}]*backdrop-filter/s)
    assert.match(
      css,
      /\.launcher-dock::before\s*\{[^}]*inset 0 0\.5px 0/s,
    )
    assert.doesNotMatch(
      css,
      /\.launcher-dock(?:::before)?\s*\{[^}]*inset 0 0 0 1px/s,
    )
    assert.doesNotMatch(
      css,
      /\.launcher-dock::before\s*\{[^}]*(?:radial-gradient|linear-gradient)/s,
    )
    assert.doesNotMatch(css, /liquid-glass-sheen/)
    assert.doesNotMatch(
      css,
      /\.launcher-dock\s*\{[^}]*(?:radial-gradient|linear-gradient)/s,
    )
    assert.doesNotMatch(
      css,
      /\.launcher-dock\s*\{[^}]*overflow:\s*hidden/s,
    )
    // Must not hardcode thin glass as the only fill (OEM loses color-mix).
    assert.doesNotMatch(
      css,
      /\.launcher-dock\s*\{[^}]*color-mix\(in srgb, #f8fafc 22%, transparent\)/s,
    )
    assert.match(
      css,
      /\.launcher-dock\s*\{[^}]*margin:\s*0 10px 8px/s,
    )
    assert.match(
      css,
      /\.launcher-dock\s*\{[^}]*padding:\s*8px 6px max\(6px,\s*var\(--safe-bottom,\s*0px\)\)/s,
    )
    assert.doesNotMatch(
      css,
      /\.launcher-dock\s*\{[^}]*margin:\s*0 10px 0\s*;/s,
    )
    assert.doesNotMatch(
      css,
      /\.launcher-dock\s*\{[^}]*margin:\s*0 10px calc\(6px \+ var\(--safe-bottom\)\)/s,
    )
  })

  it('icon plates on home and dock use an inner mask over a glass fill', () => {
    const badge = read('../../components/AppIconBadge.tsx')
    const css = readComponentsCss()
    const dock = read('../../components/LauncherDock.tsx')
    const home = readInUseHomeViewSource()
    const cell = read('../../components/LibraryAppsIconCell.tsx')
    assert.match(badge, /glass\?: boolean/)
    assert.match(badge, /is-glass/)
    assert.match(badge, /app-icon-badge-glyph is-masked/)
    assert.match(badge, /launcherIconSurface/)
    assert.match(badge, /resolveGlassGlyphColor/)
    assert.match(badge, /readHostWallpaperTone/)
    assert.match(badge, /subscribeHostWallpaper/)
    assert.match(badge, /isSeedIconMask\(icon\)/)
    assert.doesNotMatch(badge, /bindIconImageSrc/)
    assert.doesNotMatch(badge, /ensureIconBitmap/)
    assert.match(css, /--glass-plate-alpha:\s*0\.58/)
    assert.match(css, /--glass-plate-alpha-pct:\s*58%/)
    assert.match(css, /html\[data-backdrop-paint='ok'\]/)
    assert.match(
      css,
      /\.app-icon-badge\.is-glass\s*\{[^}]*background-color:\s*rgba\(255,\s*255,\s*255,\s*var\(--glass-plate-alpha\)\)/s,
    )
    assert.match(
      css,
      /\.app-icon-badge\.is-glass\s*\{[^}]*var\(--icon-plate, #ffffff\) var\(--glass-plate-alpha-pct\)/s,
    )
    assert.match(badge, /glassPlateFill/)
    assert.match(badge, /useHostBackdropPaint/)
    assert.match(badge, /backgroundColor:\s*glassPlateFill/)
    assert.match(
      css,
      /html\[data-backdrop-paint='ok'\] \.app-icon-badge\.is-glass\s*\{[^}]*backdrop-filter:\s*blur\(16px\) saturate\(1\.35\)/s,
    )
    assert.doesNotMatch(
      css,
      /^\.app-icon-badge\.is-glass\s*\{[^}]*backdrop-filter\s*:(?!\s*none)/ms,
      'icon glass blur writes only under the paint probe',
    )
    assert.match(
      css,
      /\.app-icon-badge\.is-glass\s*\{[^}]*inset 0 0\.6px 0/s,
    )
    assert.doesNotMatch(
      css,
      /\.app-icon-badge\.is-glass\s*\{[^}]*inset 0 0 0 1px/s,
    )
    // Cast shadow that lifts a tile off the wallpaper comes from one shared
    // token, for glass, plated, and baked tiles (never a per-rule literal).
    assert.match(
      css,
      /\.app-icon-badge\.is-glass\s*\{[^}]*box-shadow:[^;}]*var\(--depth-icon\)/s,
    )
    assert.match(
      css,
      /\.app-icon-badge\.is-plated\s*\{[^}]*box-shadow:\s*var\(--depth-icon\)/s,
    )
    // Custom / non-seed home tiles stay list surface (no double plate) but still
    // get --depth-icon via is-launcher when the glass prop is set.
    assert.match(badge, /glass \? 'is-launcher'/)
    assert.match(
      css,
      /\.app-icon-badge\.is-launcher:not\(\.is-glass\):not\(\.is-plated\)\s*\{[^}]*box-shadow:\s*var\(--depth-icon\)/s,
    )
    assert.equal(
      launcherIconSurface(
        { kind: 'catalog', id: 'alarm-clock', background: '#112233' },
        { glass: true, plateMode: 'app' },
      ),
      'list',
    )
    assert.doesNotMatch(css, /--depth-icon:\s*inset 0 0 0 1px/)
    assert.match(css, /html\s*\{[^}]*--depth-icon:\s*0 1px 2px/s)
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\]\s*\{[^}]*--depth-icon:/s,
    )
    assert.doesNotMatch(css, /\.app-icon-badge\.is-glass::before/)
    assert.doesNotMatch(css, /liquid-glass-sheen/)
    assert.doesNotMatch(
      css,
      /\.app-icon-badge\.is-glass\s*\{[^}]*(?:radial-gradient|linear-gradient)/s,
    )
    assert.match(dock, /glass/)
    assert.match(dock, /forceGlass/)
    assert.match(home, /glass/)
    assert.doesNotMatch(home, /forceGlass/)
    assert.match(cell, /glass=\{glass\}/)
    for (const slot of LAUNCHER_DOCK_SLOTS) {
      assert.equal(slot.icon.color, '#0f172a')
      assert.ok(slot.icon.background)
      assert.notEqual(slot.icon.background, 'transparent')
      assert.match(slot.icon.background!, /^#[0-9a-fA-F]{6}$/)
      assert.equal(
        launcherIconSurface(slot.icon, {
          glass: true,
          forceGlass: true,
          plateMode: 'transparent',
        }),
        'glass',
      )
      assert.equal(
        launcherIconSurface(slot.icon, {
          glass: true,
          forceGlass: true,
          plateMode: 'app',
        }),
        'glass',
      )
      assert.equal(
        launcherIconSurface(slot.icon, { glass: true, plateMode: 'app' }),
        'plated',
      )
    }
  })

  it('home tiles with meta color and background stay the designed plate', () => {
    const designed = {
      kind: 'catalog' as const,
      id: 'wallet',
      color: '#f0f5f2',
      background: '#1d3a2d',
    }
    assert.equal(
      launcherIconSurface(designed, { glass: true, plateMode: 'app' }),
      'plated',
    )
    assert.equal(
      launcherIconSurface(designed, {
        glass: true,
        plateMode: 'transparent',
      }),
      'glass',
    )
    assert.equal(resolveIconPaintColor(designed), '#f0f5f2')
    assert.equal(resolveGlassGlyphColor(designed), '#1d3a2d')
    const unplated = {
      kind: 'catalog' as const,
      id: 'wallet',
      color: '#1d3a2d',
    }
    assert.equal(
      launcherIconSurface(unplated, { glass: true, plateMode: 'app' }),
      'plated',
    )
    const badge = read('../../components/AppIconBadge.tsx')
    const css = readComponentsCss()
    const platedStart = badge.indexOf('if (plated || icon.background')
    const afterPlated = badge.indexOf("if (phase === 'empty'")
    assert.ok(platedStart >= 0 && afterPlated > platedStart)
    const platedBlock = badge.slice(platedStart, afterPlated)
    assert.match(platedBlock, /is-plated/)
    assert.match(platedBlock, /resolveIconPaintColor\(icon\)/)
    assert.match(platedBlock, /background\?\.trim\(\) \|\| '#ffffff'/)
    assert.doesNotMatch(platedBlock, /resolveGlassGlyphColor/)
    assert.doesNotMatch(platedBlock, /glassPlateFill/)
    assert.match(
      css,
      /\.app-icon-badge\.is-plated\s*\{[^}]*background:\s*var\(--icon-plate, #ffffff\)/s,
    )
    assert.doesNotMatch(
      css,
      /\.app-icon-badge\.is-plated\s*\{[^}]*color-mix/s,
    )
  })

  it('default wallpaper is not lifted; user photos are not filtered', () => {
    const css = readStyleBundle(join(here, '../../styles/host-chrome.css'))
    assert.match(css, /html\[data-host-wallpaper='default'\]::before/)
    assert.match(
      css,
      /html\[data-host-wallpaper='default'\]::before\s*\{[^}]*filter:\s*none/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper='default'\]::before\s*\{[^}]*brightness\(/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper='1'\]::before\s*\{[^}]*filter/s,
    )
    assert.match(css, /html\[data-host-wallpaper-tone='dark'\] \.in-use-home--launcher \.apps-icon-name/)
    assert.doesNotMatch(css, /#f4f1ea|#fffdf8|#f6f1e8|#c45c26/)
  })

  it('raster shortcuts still bake an opaque tile', () => {
    const svg = renderAppIconSvg(
      {
        kind: 'catalog',
        id: 'calendar',
        color: '#f0f5f2',
        background: '#1d3a2d',
      },
      { forRaster: true },
    )
    assert.match(svg, /<rect width="32" height="32" rx="8" fill="#1d3a2d"\/>/)
    const catalog = read('../appIcons/catalog.ts')
    assert.match(catalog, /forRaster/)
  })

  it('only partial share gets a quiet under-icon mark; no ring or corner pip', () => {
    const cell = read('../../components/LibraryAppsIconCell.tsx')
    const home = readInUseHomeViewSource()
    const tone = read('../../views/home/inUseHomeModel.ts')
    const libraryCss = readLibraryCss()
    const homeCss = read('../../styles/in-use-home.css')
    assert.match(cell, /shareTone === 'mine-peers'/)
    assert.match(cell, /apps-icon-share-mark/)
    assert.doesNotMatch(cell, /ShareNodesIcon/)
    assert.match(home, /shareToneForLocalApp/)
    assert.match(tone, /scope\.mode === 'peers'/)
    assert.doesNotMatch(tone, /scope\.mode === 'all'\) return 'mine-all'/)
    assert.match(libraryCss, /\.apps-icon-share-mark\s*\{[^}]*height:\s*3px/s)
    assert.doesNotMatch(libraryCss, /left:\s*-3px/)
    assert.doesNotMatch(
      homeCss,
      /\[data-share-tone=.*\][^{]*\{[^}]*box-shadow:\s*0 0 0 2px/s,
    )
    // Selector must be the wrap itself (not `.apps-icon-badge-wrap .app-new-badge`).
    assert.doesNotMatch(
      libraryCss,
      /\.apps-icon-badge-wrap\s*\{[^}]*box-shadow:\s*0 0 0 2px/s,
    )
  })
})
