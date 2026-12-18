/**
 * Home / dock / list app icon look: glyph size, stroke weight, shadow strength.
 * Per-device preference. Defaults are the shipped look (方案 B); the CSS tokens
 * in styles/glass-tokens.css carry the same defaults so a first paint without
 * JS matches (guarded by hostLauncherIconLook.test.ts).
 */

import { addHostCustomEventListener } from './bridgeChannel.ts'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'

export type LauncherIconLook = {
  /** Glyph box inside the plate, 1 = full plate. */
  glyphScale: number
  /** Glyph stroke width in the 24-unit Lucide space. */
  strokeWidth: number
  /** Icon drop-shadow strength factor, 0 = none, 1 = shipped. */
  shadow: number
}

export const DEFAULT_LAUNCHER_ICON_LOOK: Readonly<LauncherIconLook> = {
  glyphScale: 0.82,
  strokeWidth: 2,
  shadow: 1,
}

export const LAUNCHER_ICON_LOOK_RANGE = {
  glyphScale: { min: 0.6, max: 1, step: 0.02 },
  strokeWidth: { min: 1, max: 3, step: 0.25 },
  shadow: { min: 0, max: 1.6, step: 0.1 },
} as const satisfies Record<
  keyof LauncherIconLook,
  { min: number; max: number; step: number }
>

export const HOST_LAUNCHER_ICON_LOOK_KEY = 'sepzok.launcherIconLook.v1'
export const HOST_LAUNCHER_ICON_LOOK_CHANGE_EVENT =
  'sepzok-launcher-icon-look-change'

const FIELDS = Object.keys(DEFAULT_LAUNCHER_ICON_LOOK) as Array<
  keyof LauncherIconLook
>

function roundToStep(value: number, step: number): number {
  const scaled = Math.round(value / step)
  return Number((scaled * step).toFixed(4))
}

/** True when every field is a finite number inside its range. */
export function isLauncherIconLook(value: unknown): value is LauncherIconLook {
  if (!value || typeof value !== 'object') return false
  const rec = value as Record<string, unknown>
  return FIELDS.every((key) => {
    const n = rec[key]
    const range = LAUNCHER_ICON_LOOK_RANGE[key]
    return (
      typeof n === 'number' &&
      Number.isFinite(n) &&
      n >= range.min - 1e-9 &&
      n <= range.max + 1e-9
    )
  })
}

/** Snap a value onto its slider step. Out-of-range input throws. */
export function normalizeLauncherIconLookValue(
  key: keyof LauncherIconLook,
  value: number,
): number {
  const range = LAUNCHER_ICON_LOOK_RANGE[key]
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < range.min - 1e-9 ||
    value > range.max + 1e-9
  ) {
    throw new Error(`无效图标外观 ${key}：${String(value)}`)
  }
  return roundToStep(value, range.step)
}

function parseStoredLook(raw: string | null): LauncherIconLook {
  try {
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (isLauncherIconLook(parsed)) {
        return {
          glyphScale: parsed.glyphScale,
          strokeWidth: parsed.strokeWidth,
          shadow: parsed.shadow,
        }
      }
    }
  } catch {
    /* corrupt value: factory look */
  }
  return { ...DEFAULT_LAUNCHER_ICON_LOOK }
}

/**
 * Hot path: cache keys and every icon badge read this. Parse only when the
 * stored string changed, and hand back the same object while it has not.
 */
let lookMemo: { raw: string | null; look: LauncherIconLook } | null = null

export function loadLauncherIconLook(): LauncherIconLook {
  const raw = hostStorageGet(HOST_LAUNCHER_ICON_LOOK_KEY)
  if (lookMemo && lookMemo.raw === raw) return lookMemo.look
  const look = Object.freeze(parseStoredLook(raw))
  lookMemo = { raw, look }
  return look
}

function emit(look: LauncherIconLook): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(HOST_LAUNCHER_ICON_LOOK_CHANGE_EVENT, { detail: { look } }),
  )
}

export function saveLauncherIconLook(next: LauncherIconLook): LauncherIconLook {
  const look: LauncherIconLook = {
    glyphScale: normalizeLauncherIconLookValue('glyphScale', next.glyphScale),
    strokeWidth: normalizeLauncherIconLookValue('strokeWidth', next.strokeWidth),
    shadow: normalizeLauncherIconLookValue('shadow', next.shadow),
  }
  try {
    hostStorageSet(HOST_LAUNCHER_ICON_LOOK_KEY, JSON.stringify(look))
  } catch {
    /* ignore */
  }
  emit(look)
  return look
}

export function resetLauncherIconLook(): LauncherIconLook {
  return saveLauncherIconLook({ ...DEFAULT_LAUNCHER_ICON_LOOK })
}

export function isDefaultLauncherIconLook(look: LauncherIconLook): boolean {
  return FIELDS.every((key) => look[key] === DEFAULT_LAUNCHER_ICON_LOOK[key])
}

/** Stable key part for caches that bake the look into pixels. */
export function launcherIconLookSignature(
  look: LauncherIconLook = loadLauncherIconLook(),
): string {
  return `g${look.glyphScale}s${look.strokeWidth}`
}

export function subscribeLauncherIconLook(
  callback: (look: LauncherIconLook) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => callback(loadLauncherIconLook())
  const stop = addHostCustomEventListener(
    HOST_LAUNCHER_ICON_LOOK_CHANGE_EVENT,
    handler,
  )
  window.addEventListener('storage', handler)
  return () => {
    stop()
    window.removeEventListener('storage', handler)
  }
}

/** CSS variable values for the glyph box and shadow strength. */
export function launcherIconLookCssVars(
  look: LauncherIconLook,
): Record<'--icon-glyph-scale' | '--icon-shadow-k', string> {
  return {
    '--icon-glyph-scale': `${Math.round(look.glyphScale * 100)}%`,
    '--icon-shadow-k': String(look.shadow),
  }
}

export function applyLauncherIconLook(
  look: LauncherIconLook,
  root: HTMLElement | undefined = typeof document === 'undefined'
    ? undefined
    : document.documentElement,
): void {
  if (!root) return
  const vars = launcherIconLookCssVars(look)
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value)
  }
}

/** Boot: paint the saved look, then follow later changes. Returns the stop fn. */
export function installLauncherIconLookRuntime(): () => void {
  applyLauncherIconLook(loadLauncherIconLook())
  return subscribeLauncherIconLook((look) => applyLauncherIconLook(look))
}
