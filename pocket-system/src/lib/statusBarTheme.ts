import { resolveActiveSkinId } from './capability/appearanceSurface.ts'
import { applySkin } from './skin.ts'
import {
  clearNativeSystemUi,
  hasNativeSystemUiBridge,
  pushNativeSystemUi,
} from './systemUiSync.ts'

export type AppColorScheme = 'light' | 'dark'
export { hasNativeSystemUiBridge }

export interface StatusBarThemeInput {
  themeColor?: string | null
  colorScheme?: AppColorScheme | null
}

const THEME_COLOR_META = /<meta\b[^>]*>/gi

/** `<meta name="theme-color">` in a light-app document. set_meta still wins. */
export function themeColorFromDocumentHtml(
  html: string | null | undefined,
): string | undefined {
  if (!html) return undefined
  THEME_COLOR_META.lastIndex = 0
  let tag: RegExpExecArray | null
  while ((tag = THEME_COLOR_META.exec(html))) {
    const raw = tag[0]
    if (!/\bname\s*=\s*["']theme-color["']/i.test(raw)) continue
    const content = raw.match(/\bcontent\s*=\s*["']([^"']+)["']/i)
    return normalizeThemeColor(content?.[1])
  }
  return undefined
}

/**
 * Run / fullscreen preview status bar.
 * Explicit set_meta themeColor wins. Otherwise the document meta, so a
 * replay template that painted theme-color still fills the safe strips.
 */
export function statusBarThemeFromApp(input: {
  themeColor?: string | null
  colorScheme?: AppColorScheme | null
  indexHtml?: string | null
}): StatusBarThemeInput {
  const themeColor =
    normalizeThemeColor(input.themeColor) ??
    themeColorFromDocumentHtml(input.indexHtml)
  if (!themeColor) return {}
  const colorScheme = normalizeColorScheme(input.colorScheme)
  return colorScheme ? { themeColor, colorScheme } : { themeColor }
}

/** Normalize #RGB / #RRGGBB / #RRGGBBAA → #RRGGBB (or undefined). */
export function normalizeThemeColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const raw = value.trim()
  if (!/^#[0-9a-fA-F]{3,8}$/.test(raw)) return undefined
  if (raw.length === 4) {
    const r = raw[1]!
    const g = raw[2]!
    const b = raw[3]!
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  if (raw.length === 7) return raw.toLowerCase()
  if (raw.length === 9) return raw.slice(0, 7).toLowerCase()
  return undefined
}

export function normalizeColorScheme(
  value: unknown,
): AppColorScheme | undefined {
  if (value === 'light' || value === 'dark') return value
  return undefined
}

/** Relative luminance 0–1 for #RRGGBB; used when colorScheme omitted. */
export function luminanceOfHex(hex: string): number {
  const n = normalizeThemeColor(hex)
  if (!n) return 1
  const r = parseInt(n.slice(1, 3), 16) / 255
  const g = parseInt(n.slice(3, 5), 16) / 255
  const b = parseInt(n.slice(5, 7), 16) / 255
  const lin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function resolveColorScheme(
  themeColor: string,
  colorScheme?: AppColorScheme | null,
): AppColorScheme {
  const explicit = normalizeColorScheme(colorScheme)
  if (explicit) return explicit
  return luminanceOfHex(themeColor) < 0.45 ? 'dark' : 'light'
}

function applyWebStatusBarTheme(
  themeColor: string,
  _colorScheme: AppColorScheme,
): void {
  if (typeof document === 'undefined') return
  // Do not set documentElement.colorScheme — that flips host chrome contrast
  // while Studio still shows the skin. Native bridges still receive colorScheme.
  const root = document.documentElement
  root.style.setProperty('--pocket-status-bar-bg', themeColor)
  const themeMeta = document.querySelector('meta[name="theme-color"]')
  if (themeMeta) themeMeta.setAttribute('content', themeColor)
}

function clearWebStatusBarThemeOverride(): void {
  if (typeof document === 'undefined') return
  document.documentElement.style.removeProperty('--pocket-status-bar-bg')
}

export type StatusBarApplyPath = 'native' | 'web' | 'none'

/**
 * Apply light-app status bar theme while RunView / Studio fullscreen
 * preview is open. Workbench / create sheet keep the host skin.
 * Mirrors preferredOrientation lifecycle: apply on enter, clear on leave.
 */
export function applyAppStatusBarTheme(
  input: StatusBarThemeInput | undefined | null,
  options?: { preferWeb?: boolean },
): StatusBarApplyPath {
  const themeColor = normalizeThemeColor(input?.themeColor)
  if (!themeColor) {
    clearAppStatusBarTheme()
    return 'none'
  }
  const colorScheme = resolveColorScheme(themeColor, input?.colorScheme)

  applyWebStatusBarTheme(themeColor, colorScheme)

  if (!options?.preferWeb) {
    const native = pushNativeSystemUi(
      { themeColor, colorScheme },
      { throwOnFailure: true },
    )
    if (native === 'native') return 'native'
  }

  return 'web'
}

/** Restore host skin theme-color / status bar when leaving the light app. */
export function clearAppStatusBarTheme(): void {
  clearWebStatusBarThemeOverride()
  if (typeof document === 'undefined') return
  try {
    // applySkin pushes native window fill to the active skin (hum follows appearance).
    applySkin(resolveActiveSkinId())
  } catch {
    clearNativeSystemUi()
  }
}
