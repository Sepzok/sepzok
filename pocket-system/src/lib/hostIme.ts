/**
 * Read host soft-keyboard inset (px) from CSS vars set by viewport.ts / installed apps.
 * Forward residual inset into srcdoc iframes without double-counting .app-shell padding.
 */

function parseCssPx(raw: string): number {
  const n = Number.parseFloat(raw)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * Residual IME already applied to host chrome (--ime-bottom from viewport.ts).
 * Raw native keyboard tokens are the full IME height; maxing them here would
 * keep the iframe lifted after dismiss.
 */
export function readHostKeyboardInsetPx(): number {
  const style = getComputedStyle(document.documentElement)
  return parseCssPx(style.getPropertyValue('--ime-bottom'))
}

export function readHostKeyboardOpen(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('keyboard-open')
  )
}

/** Pure residual: host IME minus gap already below the iframe. */
export function residualKeyboardInset(
  hostInset: number,
  frameBottom: number,
  hostVisibleBottom: number,
): number {
  if (!(hostInset > 0)) return 0
  const gapBelowFrame = Math.max(0, hostVisibleBottom - frameBottom)
  return Math.max(0, Math.round(hostInset - gapBelowFrame))
}

/**
 * IME still covering the iframe after host chrome (e.g. .app-shell) padding.
 * When the shell already lifted the iframe above the keyboard, returns 0.
 */
export function residualKeyboardInsetForFrame(
  iframe: HTMLIFrameElement,
  hostInset = readHostKeyboardInsetPx(),
): number {
  const rect = iframe.getBoundingClientRect()
  const vv = window.visualViewport
  const hostVisibleBottom = vv
    ? vv.offsetTop + vv.height
    : window.innerHeight
  return residualKeyboardInset(hostInset, rect.bottom, hostVisibleBottom)
}

/** Host published a length. An env() specified value is not a px we can forward. */
function readDeclaredCssPx(raw: string): number | null {
  const match = /^(-?(?:\d+|\d*\.\d+))px$/i.exec(raw.trim())
  if (!match) return null
  const n = Number(match[1])
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** Inline --safe-* from the installed app. Null when the page still has the browser env() default. */
export function readHostSafeInsetsPx(): { safeTop: number; safeBottom: number } | null {
  const style = getComputedStyle(document.documentElement)
  const safeTop = readDeclaredCssPx(style.getPropertyValue('--safe-top'))
  const safeBottom = readDeclaredCssPx(style.getPropertyValue('--safe-bottom'))
  if (safeTop == null || safeBottom == null) return null
  return { safeTop, safeBottom }
}

/** Part of the host top inset that is still inside the iframe (0 when .app-shell already padded). */
export function residualSafeTop(
  hostSafeTop: number,
  frameTop: number,
  viewportTop: number,
): number {
  const alreadyAbove = Math.max(0, frameTop - viewportTop)
  return Math.max(0, Math.round(hostSafeTop - alreadyAbove))
}

/** Part of the host bottom inset that is still inside the iframe. */
export function residualSafeBottom(
  hostSafeBottom: number,
  frameBottom: number,
  viewportBottom: number,
): number {
  const alreadyBelow = Math.max(0, viewportBottom - frameBottom)
  return Math.max(0, Math.round(hostSafeBottom - alreadyBelow))
}

/**
 * Null when the iframe has no size yet, or the host has not published px insets.
 * A 0 result is real: the shell already consumed the inset.
 */
export function residualSafeInsetsForFrame(
  iframe: HTMLIFrameElement,
  host: { safeTop: number; safeBottom: number } | null = readHostSafeInsetsPx(),
): { safeTop: number; safeBottom: number } | null {
  if (!host) return null
  const rect = iframe.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const vv = window.visualViewport
  const viewportTop = vv ? vv.offsetTop : 0
  const viewportBottom = vv ? vv.offsetTop + vv.height : window.innerHeight
  return {
    safeTop: residualSafeTop(host.safeTop, rect.top, viewportTop),
    safeBottom: residualSafeBottom(host.safeBottom, rect.bottom, viewportBottom),
  }
}

export const HOST_LAYOUT_MESSAGE_SOURCE = 'sepzok-host-layout' as const

export type HostLayoutMessage = {
  source: typeof HOST_LAYOUT_MESSAGE_SOURCE
  type: 'ime'
  keyboardInset: number
  vvh: number
  offsetTop: number
  safeTop?: number
  safeBottom?: number
  hostImeOpen?: boolean
}

export function readPreviewSafeInsets(
  iframe: HTMLIFrameElement,
): { safeTop: number; safeBottom: number; keyboardInset: number } | null {
  const host = iframe.closest('[data-preview-device]')
  if (!host) return null
  const style = getComputedStyle(host)
  return {
    safeTop: parseCssPx(style.getPropertyValue('--preview-safe-t')),
    safeBottom: parseCssPx(style.getPropertyValue('--preview-safe-b')),
    keyboardInset: parseCssPx(style.getPropertyValue('--preview-keyboard-inset')),
  }
}

export function buildHostLayoutImeMessage(
  keyboardInset: number,
  opts?: {
    vvh?: number
    offsetTop?: number
    safeTop?: number
    safeBottom?: number
    hostImeOpen?: boolean
  },
): HostLayoutMessage {
  return {
    source: HOST_LAYOUT_MESSAGE_SOURCE,
    type: 'ime',
    keyboardInset,
    vvh: opts?.vvh ?? window.visualViewport?.height ?? window.innerHeight,
    offsetTop: opts?.offsetTop ?? window.visualViewport?.offsetTop ?? 0,
    ...(opts?.safeTop != null ? { safeTop: opts.safeTop } : {}),
    ...(opts?.safeBottom != null ? { safeBottom: opts.safeBottom } : {}),
    ...(opts?.hostImeOpen != null ? { hostImeOpen: opts.hostImeOpen } : {}),
  }
}
