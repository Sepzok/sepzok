import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'

describe('wallpaper settings genre', () => {
  it('uses a photo picker page with a cover preview and crop overlay, not a list row', async () => {
    const page = await readFile(
      new URL('../components/WallpaperSettingsPage.tsx', import.meta.url),
      'utf8',
    )
    const overlay = await readFile(
      new URL('../components/WallpaperCropOverlay.tsx', import.meta.url),
      'utf8',
    )
    const css = readSettingsCss()
    assert.match(page, /wallpaper-studio/)
    assert.match(page, /variant="primary"/)
    assert.match(page, /settings\.wallpaper\.choose/)
    assert.match(page, /settings\.wallpaper\.adjust/)
    assert.match(page, /HOST_WALLPAPER_PRESETS/)
    assert.match(page, /applyHostWallpaperPreset/)
    assert.match(page, /hostWallpaperPresetById\(presetId\)/)
    assert.match(page, /resolveHostWallpaperPresetObjectUrl/)
    assert.match(page, /presetThumbs/)
    assert.doesNotMatch(page, /src=\{preset\.src\}/)
    assert.doesNotMatch(page, /previewUrl \|\| previewPreset\.src/)
    assert.match(page, /wallpaper-presets/)
    const presets = await readFile(
      new URL('./hostWallpaperPresets.ts', import.meta.url),
      'utf8',
    )
    assert.match(presets, /pocketPackHost/)
    assert.doesNotMatch(presets, /officialEndpoints/)
    assert.match(presets, /soft-prism/)
    assert.match(presets, /HOST_WALLPAPER_DEFAULT_PRESET_ID = 'soft-prism'/)
    assert.match(presets, /HOST_WALLPAPER_BUNDLED_SOFT_PRISM_PATH/)
    assert.match(presets, /\/host-wallpapers\/soft-prism\.png/)
    assert.match(presets, /warm-crane/)
    assert.match(presets, /clean-fronds/)
    assert.match(presets, /soft-bloom/)
    assert.match(presets, /night-slate/)
    assert.match(presets, /daylight/)
    assert.match(presets, /landscape/)
    assert.match(presets, /RETIRED_PRESET_TO_NIGHT_SLATE/)
    assert.doesNotMatch(presets, /id: 'ink'/)
    assert.doesNotMatch(presets, /id: 'graphite'/)
    assert.doesNotMatch(presets, /src: '\/host-wallpaper/)
    assert.match(page, /WallpaperCropOverlay/)
    assert.doesNotMatch(page, /SettingsActionRow/)
    const chooseAt = page.indexOf('const choose')
    const applyAt = page.indexOf('const applyCrop')
    assert.ok(chooseAt > 0 && applyAt > chooseAt)
    assert.doesNotMatch(page.slice(chooseAt, applyAt), /saveHostWallpaper/)
    assert.match(page.slice(applyAt), /saveHostWallpaper/)
    assert.match(overlay, /settings\.wallpaper\.apply/)
    assert.match(overlay, /wallpaperCoverCropRect/)
    assert.match(overlay, /wallpaperCoverZoomAt/)
    assert.match(overlay, /pushOverlayBack/)
    assert.match(css, /\.wallpaper-preview[\s\S]*aspect-ratio:\s*9\s*\/\s*16/)
    assert.match(css, /\.wallpaper-presets[\s\S]*grid-template-columns:\s*repeat\(3/)
    assert.match(css, /\.wallpaper-preset\s*\{[^}]*appearance:\s*none/s)
    assert.match(css, /\.wallpaper-crop\s*\{/)
    assert.match(css, /\.wallpaper-actions \.btn[\s\S]*width:\s*100%/)
  })
})
