import type { AppIcon } from '../../types'
import {
  loadLauncherIconPlate,
  type LauncherIconPlateMode,
} from '../hostLauncherIconPlate.ts'
import { APP_ICON_IDS } from './catalog.ts'

/** Default stroke baked into public/app-icons/*.svg (used as alpha mask). */
export const APP_ICON_FILE_INK = '#1d3a2d'
export const APP_ICON_FILE_ON_TILE = '#f0f5f2'
export const APP_ICON_FILE_DIR = 'app-icons'

const SEED_IDS = new Set(APP_ICON_IDS)

export function isSeedAppIconId(id: string): boolean {
  return typeof id === 'string' && SEED_IDS.has(id.trim())
}

/** Builtin seed without a tile → CSS mask + background (any ink color, no JS bake). */
export function isSeedIconMask(icon?: AppIcon | null): boolean {
  if (!icon || icon.kind !== 'catalog' || !icon.id) return false
  if (!isSeedAppIconId(icon.id)) return false
  return !icon.background
}

export type LauncherIconSurface = 'glass' | 'plated' | 'list'

/**
 * Home / dock wallpaper treatment.
 * `glass` = translucent plate (global transparent mode, or forceGlass).
 * `plated` = opaque meta.background (or white when missing), no wallpaper remap.
 * `list` = library PNG / unplated mask path.
 */
export function launcherIconSurface(
  icon: AppIcon | null | undefined,
  opts: {
    glass?: boolean
    forceGlass?: boolean
    plateMode?: LauncherIconPlateMode
  },
): LauncherIconSurface {
  if (!opts.glass) return 'list'
  const plateMode = opts.plateMode ?? loadLauncherIconPlate()
  if (opts.forceGlass || plateMode === 'transparent') return 'glass'
  if (!icon || icon.kind !== 'catalog') return 'plated'
  if (!icon.id || !isSeedAppIconId(icon.id)) return 'list'
  return 'plated'
}

/** @deprecated use isSeedIconMask */
export function isStaticAppIconFile(icon: AppIcon): boolean {
  if (!isSeedIconMask(icon)) return false
  const color = icon.color?.trim()
  if (!color || color === 'currentColor') return true
  return color.toLowerCase() === APP_ICON_FILE_INK
}

export function staticAppIconSrc(id: string): string {
  const rel = `${APP_ICON_FILE_DIR}/${id.trim()}.svg`
  try {
    if (typeof document !== 'undefined' && document.baseURI) {
      return new URL(rel, document.baseURI).href
    }
  } catch {
    /* tests / missing base */
  }
  return `/${rel}`
}
