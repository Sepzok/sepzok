/**
 * Host WebView floor = Chromium 97 (Redmi Note 8 / OEM System WebView).
 * Layout must work at that floor via classes + feature probes.
 * Visual polish (real glass) is progressive — capable engines keep
 * translucent dock plates; never force everyone to the flat look.
 */

import { addHostCustomEventListener } from './bridgeChannel.ts'
import { isAndroidShell } from './a2hs.ts'
import { parseChromeMajorFromUa } from './hostChromeMajor.ts'
import {
  HOST_BACKDROP_PAINT_CHANGE_EVENT,
  readHostBackdropPaint,
  type HostBackdropPaint,
} from './hostBackdropPaint.ts'
/** Lowest Chromium major we intentionally keep working. */
export const MIN_HOST_CHROME_MAJOR = 97

export const HOST_WEBVIEW_COMPAT_CHANGE_EVENT = 'sepzok-webview-compat-change'

export type HostCompatLevel = 'ok' | 'limited' | 'below'

export type HostWebViewCompatReport = {
  chromeMajor: number | null
  floorMet: boolean
  selectorHas: boolean
  colorMix: boolean
  backdropPaint: HostBackdropPaint
  level: HostCompatLevel
  /** User-facing tip kind; null when nothing to show. */
  tip: 'below' | 'glassFlat' | null
}

function uaString(): string {
  if (typeof navigator === 'undefined') return ''
  return navigator.userAgent || ''
}

/** Same parser as backdrop paint (hostChromeMajor.ts). null → floorMet falls to feature probes. */
export { parseChromeMajorFromUa }

export function cssSupportsSelectorHas(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') {
    return false
  }
  try {
    return CSS.supports('selector(:has(*))')
  } catch {
    return false
  }
}

export function cssSupportsColorMix(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') {
    return false
  }
  try {
    return CSS.supports('color', 'color-mix(in srgb, #000 50%, transparent)')
  } catch {
    return false
  }
}

export function resolveHostCompatLevel(input: {
  chromeMajor: number | null
  selectorHas: boolean
  colorMix: boolean
  backdropPaint: HostBackdropPaint
  androidShell: boolean
}): HostCompatLevel {
  if (input.chromeMajor != null && input.chromeMajor < MIN_HOST_CHROME_MAJOR) {
    return 'below'
  }
  // Installed Android: flat glass / missing modern CSS → limited tip, still usable.
  if (input.androidShell) {
    if (
      input.backdropPaint === 'flat' ||
      !input.selectorHas ||
      !input.colorMix
    ) {
      return 'limited'
    }
  }
  return 'ok'
}

export function resolveHostCompatTip(
  level: HostCompatLevel,
  backdropPaint: HostBackdropPaint,
  androidShell: boolean,
): HostWebViewCompatReport['tip'] {
  if (level === 'below') return 'below'
  if (androidShell && backdropPaint === 'flat') return 'glassFlat'
  return null
}

export function evaluateHostWebViewCompat(
  opts: {
    ua?: string
    backdropPaint?: HostBackdropPaint
    androidShell?: boolean
  } = {},
): HostWebViewCompatReport {
  const ua = opts.ua ?? uaString()
  const chromeMajor = parseChromeMajorFromUa(ua)
  const selectorHas = cssSupportsSelectorHas()
  const colorMix = cssSupportsColorMix()
  const backdropPaint = opts.backdropPaint ?? readHostBackdropPaint()
  const androidShell =
    opts.androidShell ??
    (typeof window !== 'undefined' ? isAndroidShell() : false)
  const floorMet =
    chromeMajor == null
      ? selectorHas || !androidShell
      : chromeMajor >= MIN_HOST_CHROME_MAJOR
  const level = resolveHostCompatLevel({
    chromeMajor,
    selectorHas,
    colorMix,
    backdropPaint,
    androidShell,
  })
  const tip = resolveHostCompatTip(level, backdropPaint, androidShell)
  return {
    chromeMajor,
    floorMet,
    selectorHas,
    colorMix,
    backdropPaint,
    level,
    tip,
  }
}

export function applyHostWebViewCompat(report: HostWebViewCompatReport): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (report.chromeMajor != null) {
    root.dataset.hostChrome = String(report.chromeMajor)
  } else {
    delete root.dataset.hostChrome
  }
  root.dataset.hostCompat = report.level
  root.dataset.hostSelectorHas = report.selectorHas ? '1' : '0'
  root.dataset.hostColorMix = report.colorMix ? '1' : '0'
}

export function publishHostWebViewCompat(report: HostWebViewCompatReport): void {
  if (cachedReport && reportsEqual(cachedReport, report)) {
    applyHostWebViewCompat(report)
    return
  }
  cachedReport = report
  applyHostWebViewCompat(report)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(HOST_WEBVIEW_COMPAT_CHANGE_EVENT, {
        detail: { report },
      }),
    )
  }
}

/** Sync probe + attrs. Call again after backdrop paint settles. */
export function refreshHostWebViewCompat(): HostWebViewCompatReport {
  const report = evaluateHostWebViewCompat()
  publishHostWebViewCompat(report)
  return report
}

let cachedReport: HostWebViewCompatReport | null = null

function reportsEqual(
  a: HostWebViewCompatReport,
  b: HostWebViewCompatReport,
): boolean {
  return (
    a.chromeMajor === b.chromeMajor &&
    a.floorMet === b.floorMet &&
    a.selectorHas === b.selectorHas &&
    a.colorMix === b.colorMix &&
    a.backdropPaint === b.backdropPaint &&
    a.level === b.level &&
    a.tip === b.tip
  )
}

/**
 * Stable snapshot for useSyncExternalStore — must return the same object
 * reference when the report is unchanged (HostCompatNotice).
 */
export function readHostWebViewCompat(): HostWebViewCompatReport {
  const next = evaluateHostWebViewCompat()
  if (cachedReport && reportsEqual(cachedReport, next)) return cachedReport
  cachedReport = next
  return next
}

export function subscribeHostWebViewCompat(
  callback: () => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const stopCompat = addHostCustomEventListener(
    HOST_WEBVIEW_COMPAT_CHANGE_EVENT,
    callback,
  )
  const stopPaint = addHostCustomEventListener(
    HOST_BACKDROP_PAINT_CHANGE_EVENT,
    () => {
      refreshHostWebViewCompat()
      callback()
    },
  )
  return () => {
    stopCompat()
    stopPaint()
  }
}

export function resetHostWebViewCompatForTests(): void {
  cachedReport = null
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.hostChrome
    delete document.documentElement.dataset.hostCompat
    delete document.documentElement.dataset.hostSelectorHas
    delete document.documentElement.dataset.hostColorMix
  }
}
