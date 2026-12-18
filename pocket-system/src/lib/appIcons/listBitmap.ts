/**
 * Host app icons as <img src> (CDN / tiled) or CSS mask (builtin seeds).
 * Dynamic SVG uses blob: URLs — not data: encode on the main thread.
 */
import type { AppIcon } from '../../types'
import {
  readHostBackdropPaint,
  type HostBackdropPaint,
} from '../hostBackdropPaint.ts'
import {
  LAUNCHER_ON_DARK_INK,
  type HostWallpaperTone,
} from '../hostWallpaperTone.ts'
import {
  launcherIconLookSignature,
  loadLauncherIconLook,
  type LauncherIconLook,
} from '../hostLauncherIconLook.ts'
import { renderAppIconSvg } from './catalog.ts'
import { ensureIconPaths, getCachedIconPaths } from './iconCache.ts'
import {
  APP_ICON_FILE_INK,
  APP_ICON_FILE_ON_TILE,
  isSeedIconMask,
} from './iconFile.ts'

const memory = new Map<string, string>()
const pngMemory = new Map<string, string>()
const inflight = new Map<string, Promise<string | null>>()
const blobUrls = new Set<string>()

const DEFAULT_INK = APP_ICON_FILE_INK
const DEFAULT_ON_TILE = APP_ICON_FILE_ON_TILE

/** Display raster size: library grid 56 CSS px at 3×. Smaller badges scale down. */
export const ICON_PNG_PX = 168

export function iconBitmapPx(cssSize: number): number {
  const raw =
    typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
      ? window.devicePixelRatio
      : 1
  const dpr = Math.min(3, Math.max(1, raw || 1))
  return Math.max(16, Math.round(cssSize * dpr))
}

/** @deprecated use iconBitmapPx */
export const listBitmapPx = iconBitmapPx

export function resolveIconPaintColor(icon: AppIcon): string {
  const raw = icon.color?.trim()
  if (raw && raw !== 'currentColor' && /^#[0-9a-fA-F]{3,8}$/.test(raw)) {
    return raw
  }
  return icon.background ? DEFAULT_ON_TILE : DEFAULT_INK
}

function hexChannel(hex: string, i: number): number {
  const n = hex.length === 3 ? hex[i] + hex[i] : hex.slice(i * 2, i * 2 + 2)
  return parseInt(n, 16) / 255
}

/** Relative luminance 0–1 for #rgb / #rrggbb. Invalid hex → 1 (treat as light). */
export function hexLuminance(color: string): number {
  const raw = color.trim().replace(/^#/, '')
  if (raw.length !== 3 && raw.length !== 6) return 1
  if (!/^[0-9a-fA-F]+$/.test(raw)) return 1
  const r = hexChannel(raw, 0)
  const g = hexChannel(raw, 1)
  const b = hexChannel(raw, 2)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Glass icon plate alpha.
 * `ok` = blur paints → light tint. `flat` = OEM skips blur → stronger plate.
 */
export const GLASS_PLATE_ALPHA_OK_LIGHT = 0.2
export const GLASS_PLATE_ALPHA_OK_DARK = 0.24
export const GLASS_PLATE_ALPHA_FLAT_LIGHT = 0.58
export const GLASS_PLATE_ALPHA_FLAT_DARK = 0.62
/** @deprecated use GLASS_PLATE_ALPHA_FLAT_LIGHT */
export const GLASS_PLATE_ALPHA_LIGHT = GLASS_PLATE_ALPHA_FLAT_LIGHT
/** @deprecated use GLASS_PLATE_ALPHA_FLAT_DARK */
export const GLASS_PLATE_ALPHA_DARK = GLASS_PLATE_ALPHA_FLAT_DARK

export function glassPlateAlpha(
  tone: HostWallpaperTone = 'light',
  paint: HostBackdropPaint = readHostBackdropPaint(),
): number {
  if (paint === 'ok') {
    return tone === 'dark' ? GLASS_PLATE_ALPHA_OK_DARK : GLASS_PLATE_ALPHA_OK_LIGHT
  }
  return tone === 'dark' ? GLASS_PLATE_ALPHA_FLAT_DARK : GLASS_PLATE_ALPHA_FLAT_LIGHT
}

function parseCssRgbChannels(color: string): [number, number, number] {
  const raw = color.trim().replace(/^#/, '')
  if (raw.length === 3 && /^[0-9a-fA-F]+$/.test(raw)) {
    return [
      parseInt(raw[0]! + raw[0]!, 16),
      parseInt(raw[1]! + raw[1]!, 16),
      parseInt(raw[2]! + raw[2]!, 16),
    ]
  }
  if (raw.length === 6 && /^[0-9a-fA-F]+$/.test(raw)) {
    return [
      parseInt(raw.slice(0, 2), 16),
      parseInt(raw.slice(2, 4), 16),
      parseInt(raw.slice(4, 6), 16),
    ]
  }
  return [255, 255, 255]
}

/**
 * Translucent launcher plate fill as `rgba(...)`.
 * Prefer this over `color-mix` for glass badges: several OEM WebViews drop
 * `color-mix` / `backdrop-filter`, leaving only a hairline and no plate color.
 * Alpha follows host backdrop-paint probe (`ok` light / `flat` strong).
 */
export function glassPlateFill(
  plate: string | undefined,
  tone: HostWallpaperTone = 'light',
  paint: HostBackdropPaint = readHostBackdropPaint(),
): string {
  const alpha = glassPlateAlpha(tone, paint)
  const [r, g, b] = parseCssRgbChannels(plate?.trim() || '#ffffff')
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/**
 * Ink on a translucent launcher plate. Light-on-dark tile colors would vanish
 * on a light wallpaper, so they fall back to the seed ink. Dark wallpaper
 * flips dark glyphs to the light launcher ink.
 */
export function resolveGlassGlyphColor(
  icon: AppIcon,
  tone: HostWallpaperTone = 'light',
): string {
  const raw = icon.color?.trim()
  const named =
    raw && raw !== 'currentColor' && /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : null
  if (tone === 'dark') {
    const candidate = named ?? DEFAULT_INK
    return hexLuminance(candidate) < 0.62 ? LAUNCHER_ON_DARK_INK : candidate
  }
  if (named && hexLuminance(named) < 0.62) return named
  return DEFAULT_INK
}

function paintIcon(icon: AppIcon): AppIcon {
  return { ...icon, color: resolveIconPaintColor(icon) }
}

/**
 * Pass the look a bake started with: the global look can change while a bake
 * is in flight, and pixels must be stored under the key of the look they used.
 */
export function iconPngCacheKey(
  icon: AppIcon,
  look: LauncherIconLook = loadLauncherIconLook(),
): string {
  const paint = paintIcon(icon)
  return `${paint.id}|${paint.color ?? ''}|${paint.background ?? ''}|${ICON_PNG_PX}|${launcherIconLookSignature(look)}`
}

/** True when a stored PNG row belongs to a look other than `look`. */
export function isStaleLookPngKey(key: string, look: LauncherIconLook): boolean {
  return !key.endsWith(`|${launcherIconLookSignature(look)}`)
}

export function iconBitmapCacheKey(icon: AppIcon, cssSize: number): string {
  return `${iconPngCacheKey(icon)}|${Math.round(cssSize)}`
}

/** @deprecated use iconBitmapCacheKey */
export const listBitmapCacheKey = iconBitmapCacheKey

export function getCachedIconBitmap(
  icon: AppIcon,
  cssSize: number,
): string | undefined {
  return (
    pngMemory.get(iconPngCacheKey(icon)) ??
    memory.get(iconBitmapCacheKey(icon, cssSize))
  )
}

export function getIconPngDataUrl(icon: AppIcon): string | undefined {
  return pngMemory.get(iconPngCacheKey(icon))
}

/** Sync hydrate from home snapshot / IDB. Data URL only. */
export function seedIconPngDataUrl(
  icon: AppIcon,
  dataUrl: string,
  look?: LauncherIconLook,
): void {
  const url = dataUrl.trim()
  if (!url.startsWith('data:image/png')) return
  pngMemory.set(iconPngCacheKey(icon, look), url)
}

/** @deprecated use getCachedIconBitmap */
export const getCachedListBitmap = getCachedIconBitmap

export function resetIconBitmapForTests(): void {
  for (const url of blobUrls) {
    try {
      URL.revokeObjectURL(url)
    } catch {
      /* ignore */
    }
  }
  blobUrls.clear()
  memory.clear()
  pngMemory.clear()
  inflight.clear()
}

/** @deprecated use resetIconBitmapForTests */
export const resetListBitmapForTests = resetIconBitmapForTests

function launcherGlyphLookForRender(): {
  glyphScale: number
  strokeWidth: number
} {
  const look = loadLauncherIconLook()
  return { glyphScale: look.glyphScale, strokeWidth: look.strokeWidth }
}

function svgObjectUrl(icon: AppIcon, cssSize: number): string {
  const svg = renderAppIconSvg(paintIcon(icon), {
    size: cssSize,
    look: launcherGlyphLookForRender(),
  })
  if (typeof URL.createObjectURL === 'function') {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    blobUrls.add(url)
    return url
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Sync bind when path markup is already in memory (seeds + fetched CDN). */
export function bindIconImageSrc(
  icon: AppIcon,
  cssSize: number,
): string | null {
  if (icon.kind !== 'catalog') return null
  if (isSeedIconMask(icon)) return null
  const key = iconBitmapCacheKey(icon, cssSize)
  const hit = memory.get(key)
  if (hit) return hit
  if (!getCachedIconPaths(icon.id)) return null
  try {
    const url = svgObjectUrl(icon, cssSize)
    memory.set(key, url)
    return url
  } catch {
    return null
  }
}

export async function ensureIconBitmap(
  icon: AppIcon,
  cssSize: number,
): Promise<string | null> {
  if (icon.kind !== 'catalog') return null
  const png = pngMemory.get(iconPngCacheKey(icon))
  if (png) return png
  const sync = bindIconImageSrc(icon, cssSize)
  if (sync) return sync
  const key = iconBitmapCacheKey(icon, cssSize)
  const pending = inflight.get(key)
  if (pending) return pending
  const job = ensureIconPaths(icon.id)
    .then(() => bindIconImageSrc(icon, cssSize))
    .catch(() => null)
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, job)
  return job
}

/** @deprecated use ensureIconBitmap */
export const ensureListBitmap = ensureIconBitmap
