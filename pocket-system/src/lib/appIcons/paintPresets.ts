/**
 * Shared launcher icon paint presets (glyph + plate).
 * Used by the manual icon picker and Agent list_icons / schema guidance.
 * Keep hues spread so home-grid icons do not all look the same.
 */

import { t } from '../i18n/runtime.ts'
import {
  APP_ICON_INK_DARK,
  APP_ICON_INK_LIGHT,
  iconPalettePairs,
} from './iconPalette.ts'
import { hexLuminance } from './listBitmap.ts'

export type AppIconPaintPreset = {
  /** Stable id for tests / UI keys */
  id: string
  /** Glyph (stroke) #rrggbb */
  color: string
  /** Rounded plate #rrggbb */
  background: string
}

export { APP_ICON_INK_DARK, APP_ICON_INK_LIGHT }

/**
 * Historical schema / hint example pair. Models copy this constantly.
 * Agent update_create_plan appends a soft reminder; UI may still show nearby greens.
 */
export const SCHEMA_ECHO_ICON_PAINT = {
  color: '#1d3a2d',
  background: '#e8f0ec',
} as const

/** Pairs from the icon palette. Existing apps keep the hex already stored on them. */
export const APP_ICON_PAINT_PRESETS: readonly AppIconPaintPreset[] = iconPalettePairs()

/** Background swatches for the manual picker (plates only). */
export const APP_ICON_BACKGROUND_SWATCHES: readonly string[] =
  APP_ICON_PAINT_PRESETS.map((row) => row.background)

/** Glyph colors the palette actually uses. */
export const APP_ICON_FOREGROUND_SWATCHES: readonly string[] = [
  APP_ICON_INK_LIGHT,
  APP_ICON_INK_DARK,
]

export function normalizeIconPaintHex(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!/^#[0-9a-fA-F]{6}$/.test(value)) return null
  return value.toLowerCase()
}

/** True when color+background match the frozen schema-echo pair (case-insensitive). */
export function isSchemaEchoIconPaint(
  color: string | null | undefined,
  background: string | null | undefined,
): boolean {
  const c = normalizeIconPaintHex(color)
  const b = normalizeIconPaintHex(background)
  if (!c || !b) return false
  return (
    c === SCHEMA_ECHO_ICON_PAINT.color &&
    b === SCHEMA_ECHO_ICON_PAINT.background
  )
}

/** Pick light or dark ink for a plate by relative luminance. */
export function contrastInkForBackground(background: string): string {
  const lum = hexLuminance(background)
  return lum > 0.55 ? APP_ICON_INK_DARK : APP_ICON_INK_LIGHT
}

/** WCAG relative contrast (1–21). Icons aim for at least 3:1. */
export function iconPaintContrastRatio(
  foreground: string,
  background: string,
): number {
  const a = hexLuminance(foreground)
  const b = hexLuminance(background)
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

/** Graphical icon ink vs plate. Preset pairs are built to clear this. */
export const ICON_PAINT_MIN_CONTRAST_RATIO = 3

export function isPoorIconPaintContrast(
  foreground: string,
  background: string,
): boolean {
  return (
    iconPaintContrastRatio(foreground, background) < ICON_PAINT_MIN_CONTRAST_RATIO
  )
}

export function defaultPaintPreset(): AppIconPaintPreset {
  return APP_ICON_PAINT_PRESETS[0]!
}

/** One-line Agent guidance (zh). */
export function formatPaintPresetsHintZh(): string {
  const pairs = APP_ICON_PAINT_PRESETS.map(
    (row) => `${row.id}:{color:${row.color},background:${row.background}}`,
  ).join(' · ')
  return `配色从 paintPresets 选一对（按用途换色相，不要多应用同底）：${pairs}`
}

/** One-line Agent guidance (en). */
export function formatPaintPresetsHintEn(): string {
  const pairs = APP_ICON_PAINT_PRESETS.map(
    (row) => `${row.id}:{color:${row.color},background:${row.background}}`,
  ).join(' · ')
  return `Pick one paintPresets pair (vary hue by purpose; do not reuse the same plate): ${pairs}`
}

/** Appended to Agent list_icons output (kept out of catalog.ts to avoid import cycles). */
export function formatAppIconPaintPresetsList(): string {
  const presetLines = APP_ICON_PAINT_PRESETS.map(
    (row) => `- ${row.id}：color ${row.color}，background ${row.background}`,
  )
  return [t('studio.icon.listPaintPresetsLead'), ...presetLines].join('\n')
}

export function formatAppIconListWithPaintPresets(seedList: string): string {
  return [seedList, formatAppIconPaintPresetsList()].join('\n')
}
