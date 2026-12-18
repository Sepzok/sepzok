import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ICON_PALETTE_PLATE_LUMINANCE,
  ICON_PALETTE_STOPS,
  ICON_PALETTE_WARM_LUMINANCE,
  iconPalettePairs,
} from './iconPalette.ts'
import { hexLuminance } from './listBitmap.ts'
import {
  APP_ICON_INK_DARK,
  APP_ICON_INK_LIGHT,
  APP_ICON_PAINT_PRESETS,
  ICON_PAINT_MIN_CONTRAST_RATIO,
  iconPaintContrastRatio,
} from './paintPresets.ts'

function hueGap(a: number, b: number): number {
  const raw = Math.abs(a - b) % 360
  return Math.min(raw, 360 - raw)
}

describe('icon palette', () => {
  const pairs = iconPalettePairs()

  it('ships twelve hues at least 20 degrees apart', () => {
    assert.equal(ICON_PALETTE_STOPS.length, 12)
    for (let i = 0; i < ICON_PALETTE_STOPS.length; i += 1) {
      const next = ICON_PALETTE_STOPS[(i + 1) % ICON_PALETTE_STOPS.length]!
      const current = ICON_PALETTE_STOPS[i]!
      assert.ok(
        hueGap(current.hue, next.hue) >= 20,
        `${current.id} and ${next.id}`,
      )
    }
  })

  it('uses a dark glyph only for amber and lime', () => {
    const dark = ICON_PALETTE_STOPS.filter((stop) => stop.ink === 'dark').map(
      (stop) => stop.id,
    )
    assert.deepEqual(dark, ['amber', 'lime'])
  })

  it('clears the icon contrast floor and feeds paint presets', () => {
    const backgrounds = new Set<string>()
    for (const pair of pairs) {
      assert.ok(
        iconPaintContrastRatio(pair.color, pair.background) >=
          ICON_PAINT_MIN_CONTRAST_RATIO,
        pair.id,
      )
      assert.equal(backgrounds.has(pair.background), false, pair.id)
      backgrounds.add(pair.background)
      const ink =
        ICON_PALETTE_STOPS.find((stop) => stop.id === pair.id)?.ink === 'dark'
          ? APP_ICON_INK_DARK
          : APP_ICON_INK_LIGHT
      assert.equal(pair.color, ink)
      const plate = hexLuminance(pair.background)
      const target =
        ink === APP_ICON_INK_DARK
          ? ICON_PALETTE_WARM_LUMINANCE
          : ICON_PALETTE_PLATE_LUMINANCE
      assert.ok(Math.abs(plate - target) < 0.02, `${pair.id} luminance ${plate}`)
    }
    assert.deepEqual(
      APP_ICON_PAINT_PRESETS.map((row) => row.id),
      pairs.map((row) => row.id),
    )
    assert.deepEqual(
      APP_ICON_PAINT_PRESETS.map((row) => row.background),
      pairs.map((row) => row.background),
    )
  })
})
