import { readLibraryCss } from '../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { resolveGlassGlyphColor } from './appIcons/listBitmap.ts'
import {
  HOST_WALLPAPER_TONE_DARK_MAX,
  LAUNCHER_ON_DARK_INK,
  LAUNCHER_ON_LIGHT_INK,
  readHostWallpaperTone,
  sampleHostWallpaperTone,
  toneFromRgbaBytes,
} from './hostWallpaperTone.ts'
import { readStyleBundle } from '../styles/styleBundle.ts'

describe('host wallpaper tone', () => {
  afterEach(() => {
    if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.hostWallpaperTone
    }
  })

  it('classifies near-black pixels as dark and near-white as light', () => {
    const dark = new Uint8ClampedArray([12, 10, 14, 255, 8, 8, 8, 255])
    const light = new Uint8ClampedArray([248, 250, 252, 255, 255, 255, 255, 255])
    assert.equal(toneFromRgbaBytes(dark), 'dark')
    assert.equal(toneFromRgbaBytes(light), 'light')
    assert.ok(HOST_WALLPAPER_TONE_DARK_MAX === 0.45)
  })

  it('treats empty, short, or fully transparent buffers as light', () => {
    assert.equal(toneFromRgbaBytes([]), 'light')
    assert.equal(toneFromRgbaBytes([1, 2, 3]), 'light')
    assert.equal(toneFromRgbaBytes([0, 0, 0, 0, 10, 10, 10, 0]), 'light')
  })

  it('reads dataset.hostWallpaperTone and defaults missing to light', () => {
    const dataset: Record<string, string> = {}
    Object.defineProperty(globalThis, 'document', {
      value: { documentElement: { dataset } },
      configurable: true,
    })
    assert.equal(readHostWallpaperTone(), 'light')
    dataset.hostWallpaperTone = 'dark'
    assert.equal(readHostWallpaperTone(), 'dark')
    dataset.hostWallpaperTone = 'light'
    assert.equal(readHostWallpaperTone(), 'light')
  })

  it('sampleHostWallpaperTone returns light when canvas decode is unavailable', async () => {
    const blob = new Blob([new Uint8Array([0, 0, 0])], { type: 'image/png' })
    assert.equal(await sampleHostWallpaperTone(blob), 'light')
    assert.equal(await sampleHostWallpaperTone(new Blob()), 'light')
  })

  it('flips dark glass glyphs on a dark wallpaper and keeps light ones', () => {
    assert.equal(
      resolveGlassGlyphColor(
        { kind: 'catalog', id: 'plus', color: '#0f172a', background: '#2563eb' },
        'dark',
      ),
      LAUNCHER_ON_DARK_INK,
    )
    assert.equal(
      resolveGlassGlyphColor(
        { kind: 'catalog', id: 'home', color: '#1d3a2d' },
        'dark',
      ),
      LAUNCHER_ON_DARK_INK,
    )
    assert.equal(
      resolveGlassGlyphColor(
        {
          kind: 'catalog',
          id: 'calendar',
          color: '#f0f5f2',
          background: '#1d3a2d',
        },
        'dark',
      ),
      '#f0f5f2',
    )
    assert.equal(
      resolveGlassGlyphColor(
        { kind: 'catalog', id: 'plus', color: '#0f172a', background: '#2563eb' },
        'light',
      ),
      '#0f172a',
    )
    assert.equal(LAUNCHER_ON_LIGHT_INK, '#0f172a')
  })

  it('chrome CSS binds launcher labels to wallpaper tone and leaves the library overlay', async () => {
    const css = readStyleBundle(new URL('../styles/host-chrome.css', import.meta.url))
    const library = readLibraryCss()
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.in-use-home--launcher \.apps-icon-name/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\] \.in-use-home--launcher \.apps-icon-name/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.launcher-dock-label/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.in-use-home--launcher \.empty-pocket-title/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.in-use-home--launcher \.home-remix-title/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\][^{]*\.apps-icon-name[^{]*\{[^}]*#f8fafc/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.apps-icon-name[^{]*\{[^}]*#0f172a/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.launcher-dock-label[^{]*\{[^}]*#0f172a/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.apps-icon-name[^{]*\{[^}]*rgba\(255,\s*255,\s*255/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.apps-icon-name[^{]*\{[^}]*-webkit-text-stroke:\s*0\.4px/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.apps-icon-name[^{]*\{[^}]*text-shadow:\s*0 1px 1\.5px/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.apps-icon-name[^{]*\{[^}]*0 0 10px/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.apps-icon-name[^{]*\{[^}]*filter:\s*drop-shadow/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.apps-icon-name[^{]*\{[^}]*#f8fafc/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\][^{]*\.empty-pocket-body[^{]*\{[^}]*-webkit-text-stroke:\s*0\.35px/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\][^{]*\.empty-pocket-body[^{]*\{[^}]*text-shadow:\s*0 1px 1\.5px/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.empty-pocket-body[^{]*\{[^}]*rgba\(15,\s*23,\s*42/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper-tone='dark'\][^{]*\.empty-pocket-body[^{]*\{[^}]*0 0 10px/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.app-icon-badge\.is-glass\s*\{[^}]*background-color:\s*rgba\(255,\s*255,\s*255,\s*var\(--glass-plate-alpha\)\)/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.app-icon-badge\.is-glass\s*\{[^}]*var\(--icon-plate, #ffffff\) var\(--glass-plate-alpha-pct\)/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.app-icon-badge\.is-glass\s*\{[^}]*inset 0 0 0 1px/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.launcher-dock\s*\{/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\] \.launcher-home-search-bar[\s\S]*?var\(--host-tip-glass-alpha\)[\s\S]*?#0f172a/,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper\] \.host-home-info-parked\s*,/,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper\] \.host-home-info-tips\s*,/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='dark'\][^{]*\.host-home-info-device-name[^{]*\{[^}]*#f8fafc/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper-tone='light'\][^{]*\.host-home-info-tip-text[^{]*\{[^}]*rgba\(15,\s*23,\s*42/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\] \.home-chat-dock-row\s*,/s,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\] \.home-pager-chrome-search-bar[\s\S]*?var\(--host-tip-glass-pct\)/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\] \.home-chat-dock-search[\s\S]*?var\(--host-tip-glass-pct\)/,
    )
    assert.match(
      css,
      /html\[data-host-wallpaper\] \.home-chat-dock-search-cancel\s*\{[^}]*#0f172a/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper\] \.home-pager-chrome-cluster\s*\{/s,
    )
    assert.doesNotMatch(
      css,
      /html\[data-host-wallpaper-tone='dark'\] \.library-store/,
    )
    assert.match(
      library,
      /\.library-store\.host-page \.host-page-head\s*\{[^}]*background:\s*var\(--color-bg\)/s,
    )
    assert.match(
      library,
      /\.apps-icon-name\s*\{[^}]*color:\s*var\(--color-text\)/s,
    )
  })
})
