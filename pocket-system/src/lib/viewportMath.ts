/**
 * Pure IME / visual-viewport geometry for the Sepzok host.
 * Native shells write raw --android-ime-bottom / --ios-keyboard-bottom;
 * layout may already have shrunk (adjustResize / resizes-content).
 */

/** Ignore nav-bar jitter when deciding the keyboard is closed. */
export const CLOSED_IME_PX = 24

/**
 * Unfocused visualViewport shortfall at least this tall is a stale keyboard,
 * not browser chrome. Chrome toolbars stay under ~120px; phone keyboards
 * start around 200px. After dismiss, vv.height often stays short and would
 * keep #root (--vvh) above the wallpaper.
 */
export const UNFOCUSED_STALE_VV_PX = 150

/**
 * Android WebView often reports innerHeight 0 after a long background.
 * Writing `--vvh: 0px` collapses `#root` (max-height) to a blank fill.
 * Keep the last good height instead of stamping zero.
 */
export const MIN_STABLE_VIEWPORT_PX = 48

/** Usable layout height, or null to leave `--vvh` untouched. */
export function stableLayoutHeight(
  innerHeight: number,
  lastGood: number,
): number | null {
  const inner = Math.max(0, Math.round(innerHeight))
  if (inner >= MIN_STABLE_VIEWPORT_PX) return inner
  const kept = Math.max(0, Math.round(lastGood))
  if (kept >= MIN_STABLE_VIEWPORT_PX) return kept
  return null
}

/**
 * Android WebView: use the native view height when the host published it.
 * adjustResize shrinks that height with the keyboard, so a stale taller
 * innerHeight must not win. Zero means the host has not measured yet.
 */
export function nativeShellLayoutHeightPx(opts: {
  innerHeight: number
  nativeLayoutHeightPx: number
}): number {
  const inner = Math.max(0, Math.round(opts.innerHeight))
  const native = Math.max(0, Math.round(opts.nativeLayoutHeightPx))
  if (native > 0) return native
  return inner
}

/**
 * iOS WKWebView: prefer the larger of window.innerHeight and the native
 * view bounds height (`--ios-layout-height`). innerHeight alone can sit short
 * of the home-indicator edge. The WK view bounds stay full when the keyboard
 * overlays, so the larger value is the edge-to-edge height.
 */
export function iosShellLayoutHeightPx(opts: {
  innerHeight: number
  iosLayoutHeightPx: number
}): number {
  const inner = Math.max(0, Math.round(opts.innerHeight))
  const native = Math.max(0, Math.round(opts.iosLayoutHeightPx))
  return Math.max(inner, native)
}

/** Keep the focused cluster this far inside the visible band. */
export const FOCUS_BAND_MARGIN_PX = 12

/** Backdrop already pads --ime-bottom; keyboard-open modal is max-height: 100%. */
export const KEYBOARD_OPEN_MODAL_PAD_MIN_PX = 12

/**
 * Remaining backdrop content height after IME padding.
 * Overlay: vvh stays full, imeBottom is the keyboard.
 * adjustResize / already-shrunk vv: imeBottom is residual only — do not
 * subtract the keyboard a second time.
 */
export function keyboardOpenModalMaxHeightPx(opts: {
  vvh: number
  imeBottom: number
  paddingMin?: number
}): number {
  const vvh = Math.max(0, opts.vvh)
  const min = opts.paddingMin ?? KEYBOARD_OPEN_MODAL_PAD_MIN_PX
  const top = min
  const bottom = Math.max(min, Math.max(0, opts.imeBottom))
  return Math.max(0, Math.round(vvh - top - bottom))
}

export function layoutImeOverlapPx(opts: {
  innerHeight: number
  closedInnerHeight: number
  rawImePx: number
}): number {
  const inner = Math.max(0, opts.innerHeight)
  const closed = Math.max(inner, opts.closedInnerHeight)
  const raw = Math.max(0, opts.rawImePx)
  if (raw <= CLOSED_IME_PX) return 0
  const shrink = Math.max(0, closed - inner)
  return Math.max(0, Math.round(raw - shrink))
}

/**
 * Leftover IME after layout height already consumed the keyboard.
 * When --vvh is visualViewport.height, vvConsumedPx is the keyboard
 * already subtracted from #root — do not also write it to --ime-bottom.
 */
export function layoutResidualImePx(opts: {
  innerHeight: number
  closedInnerHeight: number
  rawImePx: number
  vvConsumedPx: number
}): number {
  const leftover = layoutImeOverlapPx({
    innerHeight: opts.innerHeight,
    closedInnerHeight: opts.closedInnerHeight,
    rawImePx: opts.rawImePx,
  })
  return Math.max(0, leftover - Math.max(0, Math.round(opts.vvConsumedPx)))
}

/** Pixels already taken out of --vvh when it uses visualViewport.height. */
export function layoutVvConsumedImePx(opts: {
  imeOpen: boolean
  innerHeight: number
  vvHeight: number
  keyboardInset: number
}): number {
  if (!opts.imeOpen) return 0
  const vvh = layoutViewportHeight({
    innerHeight: opts.innerHeight,
    vvHeight: opts.vvHeight,
    imeOpen: opts.imeOpen,
  })
  if (vvh === Math.max(0, opts.innerHeight)) return 0
  return Math.max(0, Math.round(opts.keyboardInset))
}

export function nextClosedInnerHeight(opts: {
  innerHeight: number
  rawImePx: number
  closedInnerHeight: number
  pendingClosedInnerHeight: number
}): { closedInnerHeight: number; pendingClosedInnerHeight: number } {
  const inner = Math.max(0, opts.innerHeight)
  const closed = Math.max(0, opts.closedInnerHeight)
  if (opts.rawImePx > CLOSED_IME_PX) {
    return {
      closedInnerHeight: Math.max(closed, inner),
      pendingClosedInnerHeight: 0,
    }
  }
  if (inner > closed) {
    return { closedInnerHeight: inner, pendingClosedInnerHeight: 0 }
  }
  if (
    opts.pendingClosedInnerHeight > 0 &&
    Math.abs(opts.pendingClosedInnerHeight - inner) <= 48
  ) {
    return { closedInnerHeight: inner, pendingClosedInnerHeight: 0 }
  }
  return {
    closedInnerHeight: closed || inner,
    pendingClosedInnerHeight: inner,
  }
}

/**
 * Pixels of visualViewport that are the soft keyboard.
 * Focused: the whole shortfall (content sits above the keyboard).
 * Unfocused: a keyboard-sized shortfall is stale after dismiss and counts
 * as 0 so --vvh returns to innerHeight. A smaller shortfall still fits
 * browser chrome.
 */
export function visualViewportKeyboardInsetPx(opts: {
  layoutHeight: number
  vvHeight: number
  vvOffsetTop: number
  textEntryFocused: boolean
}): number {
  const layout = Math.max(0, opts.layoutHeight)
  const vv = Math.max(0, opts.vvHeight)
  const top = Math.max(0, opts.vvOffsetTop)
  const shortfall = Math.max(0, Math.round(layout - vv - top))
  if (shortfall <= CLOSED_IME_PX) return 0
  if (opts.textEntryFocused) return shortfall
  if (shortfall >= UNFOCUSED_STALE_VV_PX) return 0
  return shortfall
}

/** keyboard-open follows leftover overlap / inset only — never a short visualViewport. */
export function shouldMarkKeyboardOpen(opts: {
  overlap: number
  keyboardInset: number
  rawImePx: number
}): boolean {
  return (
    opts.overlap > 0 ||
    opts.keyboardInset > CLOSED_IME_PX ||
    opts.rawImePx > CLOSED_IME_PX
  )
}

/**
 * --vvh after the IME closes must use innerHeight. A stale visualViewport
 * (common after dismiss) would otherwise keep #root / the iframe short.
 */
export function layoutViewportHeight(opts: {
  innerHeight: number
  vvHeight: number
  imeOpen: boolean
}): number {
  const inner = Math.max(0, opts.innerHeight)
  const vv = Math.max(0, opts.vvHeight)
  if (!opts.imeOpen) return inner
  return vv > 0 ? vv : inner
}

export function scrollDeltaToFitRect(
  rect: { top: number; bottom: number },
  band: { top: number; bottom: number },
  margin = FOCUS_BAND_MARGIN_PX,
): number {
  const topLimit = band.top + margin
  const bottomLimit = band.bottom - margin
  if (bottomLimit <= topLimit) {
    return Math.round(rect.bottom - (band.bottom - margin))
  }
  const height = rect.bottom - rect.top
  const room = bottomLimit - topLimit
  if (height > room) {
    return Math.round(rect.bottom - bottomLimit)
  }
  if (rect.bottom > bottomLimit) {
    return Math.round(rect.bottom - bottomLimit)
  }
  if (rect.top < topLimit) {
    return Math.round(rect.top - topLimit)
  }
  return 0
}
