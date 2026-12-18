import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  clampWallpaperCoverScale,
  wallpaperCoverCropRect,
  wallpaperCoverFromRect,
  wallpaperCoverScale,
  wallpaperCoverZoomAt,
} from './hostWallpaperCrop.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('host wallpaper cover crop', () => {
  it('covers a portrait photo into a phone viewport, centered at scale 1', () => {
    const view = { viewWidth: 390, viewHeight: 844 }
    const image = { imageWidth: 1080, imageHeight: 2400 }
    const cover = wallpaperCoverScale(1080, 2400, 390, 844)
    assert.ok(cover > 390 / 1080 - 1e-9)
    const rect = wallpaperCoverCropRect({
      ...image,
      ...view,
      scale: 1,
      panX: 0,
      panY: 0,
    })
    assert.ok(rect)
    assert.ok(Math.abs(rect.sw - 1080) < 1)
    assert.ok(rect.sh < 2400)
    assert.ok(rect.sy > 0)
    assert.ok(rect.sy + rect.sh <= 2400 + 1e-6)
  })

  it('covers a landscape photo into the same phone viewport', () => {
    const rect = wallpaperCoverCropRect({
      imageWidth: 1920,
      imageHeight: 1080,
      viewWidth: 390,
      viewHeight: 844,
      scale: 1,
      panX: 0,
      panY: 0,
    })
    assert.ok(rect)
    assert.ok(Math.abs(rect.sh - 1080) < 1)
    assert.ok(rect.sw < 1920)
    assert.ok(rect.sx > 0)
  })

  it('rejects letterboxing: scale below 1 clamps to cover', () => {
    assert.equal(clampWallpaperCoverScale(0.4), 1)
    const a = wallpaperCoverCropRect({
      imageWidth: 1080,
      imageHeight: 2400,
      viewWidth: 390,
      viewHeight: 844,
      scale: 0.4,
      panX: 0,
      panY: 0,
    })
    const b = wallpaperCoverCropRect({
      imageWidth: 1080,
      imageHeight: 2400,
      viewWidth: 390,
      viewHeight: 844,
      scale: 1,
      panX: 0,
      panY: 0,
    })
    assert.ok(a && b)
    assert.ok(Math.abs(a.sx - b.sx) < 0.01)
    assert.ok(Math.abs(a.sy - b.sy) < 0.01)
    assert.ok(Math.abs(a.sw - b.sw) < 0.01)
  })

  it('zooms about a point and can pan the crop to the top edge', () => {
    const base = {
      imageWidth: 1080,
      imageHeight: 2400,
      viewWidth: 390,
      viewHeight: 844,
    }
    const zoomed = wallpaperCoverZoomAt({
      ...base,
      scale: 1,
      panX: 0,
      panY: 0,
      nextScale: 2,
      originX: 195,
      originY: 80,
    })
    assert.ok(zoomed.scale >= 2 - 1e-9)
    const top = wallpaperCoverCropRect({
      ...base,
      scale: 2,
      panX: 0,
      panY: 4000,
    })
    assert.ok(top)
    assert.ok(top.sy < 2)
    const back = wallpaperCoverFromRect({
      ...base,
      crop: top,
    })
    const again = wallpaperCoverCropRect({ ...base, ...back })
    assert.ok(again)
    assert.ok(Math.abs(again.sy - top.sy) < 2)
    assert.ok(Math.abs(again.sw - top.sw) < 2)
  })

  it('save and install keep the original and apply a user crop, not screenshot chrome', () => {
    const src = readFileSync(join(here, 'hostWallpaper.ts'), 'utf8')
    assert.match(src, /rasterizeWallpaperCrop/)
    assert.match(src, /isWallpaperCoverCrop/)
    assert.doesNotMatch(src, /cropWallpaperScreenshotChrome/)
    assert.doesNotMatch(src, /looksLikeScreenshotName/)
    assert.doesNotMatch(src, /WALLPAPER_CHROME_TOP_FLOOR/)
  })
})
