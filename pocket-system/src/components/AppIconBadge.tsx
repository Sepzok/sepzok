import { useEffect, useRef, useState } from 'react'
import type { AppIcon } from '../types'
import {
  getIconPngDataUrl,
  glassPlateFill,
  resolveGlassGlyphColor,
  resolveIconPaintColor,
} from '../lib/appIcons/listBitmap.ts'
import {
  readHostBackdropPaint,
  subscribeHostBackdropPaint,
  type HostBackdropPaint,
} from '../lib/hostBackdropPaint.ts'
import {
  scheduleIconPngBake,
  whenIconPngReady,
} from '../lib/appIcons/iconPngCache.ts'
import { DEFAULT_APP_ICON_ID } from '../lib/appIcons/catalog.ts'
import { appIconMaskSrc } from '../lib/appIcons/iconMaskUrl.ts'
import {
  isSeedAppIconId,
  isSeedIconMask,
  launcherIconSurface,
} from '../lib/appIcons/iconFile.ts'
import {
  launcherIconLookSignature,
  loadLauncherIconLook,
  subscribeLauncherIconLook,
  type LauncherIconLook,
} from '../lib/hostLauncherIconLook.ts'
import {
  loadLauncherIconPlate,
  subscribeLauncherIconPlate,
  type LauncherIconPlateMode,
} from '../lib/hostLauncherIconPlate.ts'
import { subscribeHostWallpaper } from '../lib/hostWallpaper.ts'
import {
  readHostWallpaperTone,
  type HostWallpaperTone,
} from '../lib/hostWallpaperTone.ts'

function useHostWallpaperTone(): HostWallpaperTone {
  const [tone, setTone] = useState(readHostWallpaperTone)
  useEffect(
    () => subscribeHostWallpaper(() => setTone(readHostWallpaperTone())),
    [],
  )
  return tone
}

function useHostBackdropPaint(): HostBackdropPaint {
  const [paint, setPaint] = useState(readHostBackdropPaint)
  useEffect(() => subscribeHostBackdropPaint(setPaint), [])
  return paint
}

function useLauncherIconPlate(): LauncherIconPlateMode {
  const [mode, setMode] = useState(loadLauncherIconPlate)
  useEffect(() => subscribeLauncherIconPlate(setMode), [])
  return mode
}

/** Wait for the look to stop changing before baking bitmaps for it. */
const LOOK_BAKE_SETTLE_MS = 250

function useLauncherIconLook(): LauncherIconLook {
  const [look, setLook] = useState(loadLauncherIconLook)
  useEffect(() => subscribeLauncherIconLook(setLook), [])
  return look
}

/** Unified missing/loading/error glyph. No tile. */
export const DEFAULT_APP_PLACEHOLDER_ICON: AppIcon = {
  kind: 'catalog',
  id: DEFAULT_APP_ICON_ID,
}

interface AppIconBadgeProps {
  icon?: AppIcon | null
  /** Accessible name when `label` is omitted */
  name?: string
  size?: number
  className?: string
  /** Accessible label; decorative when omitted */
  label?: string
  /** Native img decode delay for offscreen cells. Does not stagger JS bind. */
  lazy?: boolean
  /** Home / dock on wallpaper: glass plate, glyph not baked into an opaque tile. */
  glass?: boolean
  /** Override: keep glass even when global plate mode is app. */
  forceGlass?: boolean
}

type Phase = 'empty' | 'loading' | 'ready' | 'error'

function PlatedPlaceholderMask({
  size,
  className,
  label,
  strokeWidth,
}: {
  size: number
  className: string
  label?: string
  strokeWidth: number
}) {
  const maskSrc = appIconMaskSrc(DEFAULT_APP_PLACEHOLDER_ICON.id, strokeWidth)
  const ink = resolveIconPaintColor(DEFAULT_APP_PLACEHOLDER_ICON)
  return (
    <span
      className={`${className} is-plated`}
      style={{
        width: size,
        height: size,
        ['--icon-plate' as string]: '#ffffff',
      }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span
        className="app-icon-badge-glyph is-masked"
        style={{
          backgroundColor: ink,
          WebkitMaskImage: `url("${maskSrc}")`,
          maskImage: `url("${maskSrc}")`,
        }}
      />
    </span>
  )
}

function PlaceholderMask({
  size,
  className,
  label,
  glass,
  plated,
  tone,
  paint,
  strokeWidth,
}: {
  size: number
  className: string
  label?: string
  glass: boolean
  plated?: boolean
  tone: HostWallpaperTone
  paint: HostBackdropPaint
  strokeWidth: number
}) {
  if (plated && !glass) {
    return (
      <PlatedPlaceholderMask
        size={size}
        className={className}
        label={label}
        strokeWidth={strokeWidth}
      />
    )
  }
  const maskSrc = appIconMaskSrc(DEFAULT_APP_PLACEHOLDER_ICON.id, strokeWidth)
  const ink = glass
    ? resolveGlassGlyphColor(DEFAULT_APP_PLACEHOLDER_ICON, tone)
    : resolveIconPaintColor(DEFAULT_APP_PLACEHOLDER_ICON)
  const style = { width: size, height: size }
  if (glass) {
    return (
      <span
        className={`${className} is-glass`}
        style={{
          ...style,
          backgroundColor: glassPlateFill('#ffffff', tone, paint),
        }}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <span
          className="app-icon-badge-glyph is-masked"
          style={{
            backgroundColor: ink,
            WebkitMaskImage: `url("${maskSrc}")`,
            maskImage: `url("${maskSrc}")`,
          }}
        />
      </span>
    )
  }
  return (
    <span
      className={`${className} is-masked`}
      style={{
        ...style,
        backgroundColor: ink,
        WebkitMaskImage: `url("${maskSrc}")`,
        maskImage: `url("${maskSrc}")`,
      }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  )
}

export function AppIconBadge({
  icon,
  name,
  size = 20,
  className = '',
  label,
  lazy = false,
  glass = false,
  forceGlass = false,
}: AppIconBadgeProps) {
  const wallpaperTone = useHostWallpaperTone()
  const backdropPaint = useHostBackdropPaint()
  const plateMode = useLauncherIconPlate()
  const iconLook = useLauncherIconLook()
  const surface = launcherIconSurface(icon, { glass, forceGlass, plateMode })
  const useGlass = surface === 'glass'
  const plated = surface === 'plated'
  const seedCatalog =
    icon?.kind === 'catalog' && Boolean(icon.id) && isSeedAppIconId(icon.id)
  // Custom / non-seed icons: memory PNG if present; bake async (not cold path).
  const customSrc =
    !seedCatalog && icon?.kind === 'catalog'
      ? getIconPngDataUrl(icon)
      : undefined
  const [glyphSrc, setGlyphSrc] = useState(customSrc || '')
  const lookSigRef = useRef(launcherIconLookSignature(iconLook))
  useEffect(() => {
    // A slider drag fires many looks. Bake only the one the user settles on;
    // first paint and icon changes bake at once.
    const sig = launcherIconLookSignature(iconLook)
    const lookChanged = sig !== lookSigRef.current
    lookSigRef.current = sig
    if (seedCatalog || !icon || icon.kind !== 'catalog') return
    const hit = getIconPngDataUrl(icon)
    if (hit) {
      setGlyphSrc(hit)
      return
    }
    let cancelled = false
    const start = () => {
      scheduleIconPngBake(icon)
      void whenIconPngReady(icon).then((url) => {
        if (!cancelled && url) setGlyphSrc(url)
      })
    }
    const timer = lookChanged ? setTimeout(start, LOOK_BAKE_SETTLE_MS) : null
    if (!timer) start()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [seedCatalog, icon, iconLook])
  const phase: Phase = (() => {
    if (seedCatalog) return 'ready'
    if (plated || (useGlass && icon?.kind === 'catalog')) return 'ready'
    if (glyphSrc || customSrc) return 'ready'
    if (icon && icon.kind === 'catalog' && isSeedIconMask(icon)) return 'ready'
    if (!icon || icon.kind !== 'catalog') return 'empty'
    return 'empty'
  })()

  // Home / dock wallpaper context (`glass` prop): share --depth-icon even for
  // non-seed PNG / mask paths that never take is-glass or is-plated.
  const rootClass =
    `app-icon-badge ${glass ? 'is-launcher' : ''} ${className}`.trim()
  const style = { width: size, height: size }
  const a11y = label || name

  // Builtin catalog icons: always static SVG mask — never wait on PNG bake.
  if (seedCatalog && icon?.kind === 'catalog') {
    const maskSrc = appIconMaskSrc(icon.id, iconLook.strokeWidth)
    if (useGlass) {
      const ink = resolveGlassGlyphColor(icon, wallpaperTone)
      const plate = icon.background?.trim() || '#ffffff'
      return (
        <span
          className={`${rootClass} is-glass`}
          style={{
            ...style,
            backgroundColor: glassPlateFill(plate, wallpaperTone, backdropPaint),
            ['--icon-plate' as string]: plate,
          }}
          role={a11y ? 'img' : undefined}
          aria-label={a11y}
          aria-hidden={a11y ? undefined : true}
        >
          <span
            className="app-icon-badge-glyph is-masked"
            style={{
              backgroundColor: ink,
              WebkitMaskImage: `url("${maskSrc}")`,
              maskImage: `url("${maskSrc}")`,
            }}
          />
        </span>
      )
    }
    if (plated || icon.background?.trim()) {
      const plate = icon.background?.trim() || '#ffffff'
      const ink = resolveIconPaintColor(icon)
      return (
        <span
          className={`${rootClass} is-plated`}
          style={{
            ...style,
            ['--icon-plate' as string]: plate,
          }}
          role={a11y ? 'img' : undefined}
          aria-label={a11y}
          aria-hidden={a11y ? undefined : true}
        >
          <span
            className="app-icon-badge-glyph is-masked"
            style={{
              backgroundColor: ink,
              WebkitMaskImage: `url("${maskSrc}")`,
              maskImage: `url("${maskSrc}")`,
            }}
          />
        </span>
      )
    }
    const ink = resolveIconPaintColor(icon)
    return (
      <span
        className={`${rootClass} is-masked`}
        style={{
          ...style,
          backgroundColor: ink,
          WebkitMaskImage: `url("${maskSrc}")`,
          maskImage: `url("${maskSrc}")`,
        }}
        role={a11y ? 'img' : undefined}
        aria-label={a11y}
        aria-hidden={a11y ? undefined : true}
      />
    )
  }

  if (phase === 'empty' || !glyphSrc) {
    return (
      <PlaceholderMask
        size={size}
        className={rootClass}
        label={a11y}
        glass={useGlass}
        plated={plated}
        tone={wallpaperTone}
        paint={backdropPaint}
        strokeWidth={iconLook.strokeWidth}
      />
    )
  }

  return (
    <span
      className={rootClass}
      style={style}
      role={a11y ? 'img' : undefined}
      aria-label={a11y}
      aria-hidden={a11y ? undefined : true}
    >
      <img
        src={glyphSrc}
        alt=""
        width={size}
        height={size}
        draggable={false}
        decoding="async"
        loading={lazy ? 'lazy' : undefined}
      />
    </span>
  )
}
