/**
 * Icon plate + glyph pairs.
 * Twelve hues, spaced in OKLCH. Plates share one sRGB luminance so the grid
 * has one weight. Amber and lime cannot stay that dark without turning brown,
 * so those two use a lighter plate and the dark glyph.
 */

import { maxInGamutChroma, oklchToHex } from '../color/oklch.ts'
import { hexLuminance } from './listBitmap.ts'

/** Light glyph on the shared dark plates. */
export const APP_ICON_INK_LIGHT = '#f0f5f2'
/** Dark glyph on the amber and lime plates. */
export const APP_ICON_INK_DARK = '#0f172a'

export type IconPaletteInk = 'light' | 'dark'

export type IconPaletteStop = {
  id: string
  /** OKLCH hue, degrees. */
  hue: number
  ink: IconPaletteInk
}

export type IconPalettePair = {
  id: string
  hue: number
  color: string
  background: string
}

/** Light-glyph plates sit on this sRGB luminance. */
export const ICON_PALETTE_PLATE_LUMINANCE = 0.26
/** Dark-glyph plates (amber, lime) sit higher so the hue stays recognizable. */
export const ICON_PALETTE_WARM_LUMINANCE = 0.52
const CHROMA_CAP = 0.16

export const ICON_PALETTE_STOPS: readonly IconPaletteStop[] = [
  { id: 'rose', hue: 20, ink: 'light' },
  { id: 'orange', hue: 50, ink: 'light' },
  { id: 'amber', hue: 85, ink: 'dark' },
  { id: 'lime', hue: 118, ink: 'dark' },
  { id: 'green', hue: 152, ink: 'light' },
  { id: 'teal', hue: 175, ink: 'light' },
  { id: 'sky', hue: 215, ink: 'light' },
  { id: 'blue', hue: 242, ink: 'light' },
  { id: 'indigo', hue: 268, ink: 'light' },
  { id: 'violet', hue: 298, ink: 'light' },
  { id: 'purple', hue: 328, ink: 'light' },
  { id: 'pink', hue: 352, ink: 'light' },
]

function plateHex(hue: number, targetLuminance: number): string {
  let best: { distance: number; hex: string } | null = null
  for (let l = 0.2; l <= 0.85; l += 0.002) {
    const c = Math.min(maxInGamutChroma(l, hue), CHROMA_CAP)
    const hex = oklchToHex({ l, c, h: hue })
    const distance = Math.abs(hexLuminance(hex) - targetLuminance)
    if (!best || distance < best.distance) best = { distance, hex }
  }
  if (!best) throw new Error(`icon palette: no plate for hue ${hue}`)
  return best.hex
}

export function iconPalettePairs(
  stops: readonly IconPaletteStop[] = ICON_PALETTE_STOPS,
): IconPalettePair[] {
  return stops.map((stop) => {
    const lightPlate = stop.ink === 'light'
    return {
      id: stop.id,
      hue: stop.hue,
      color: lightPlate ? APP_ICON_INK_LIGHT : APP_ICON_INK_DARK,
      background: plateHex(
        stop.hue,
        lightPlate ? ICON_PALETTE_PLATE_LUMINANCE : ICON_PALETTE_WARM_LUMINANCE,
      ),
    }
  })
}
