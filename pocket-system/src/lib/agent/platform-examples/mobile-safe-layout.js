/**
 * Sepzok platform example: mobile safe layout (status bar + soft keyboard)
 * Source of truth for Agent tool read_platform_example id=mobile-safe-layout
 * Use mode has no host top bar — the app fills the content area.
 * Runtime injects LAYOUT_ASSIST (--vvh / --keyboard-inset / focus scroll / host IME forward).
 * Apps MUST still size fixed chrome with --vvh / --vv-offset-top (assist cannot rewrite your CSS).
 *
 * REQUIRED in index.html <head>:
 * <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
 *
 * REQUIRED CSS for fixed/sticky chrome:
 * :root { --vvh: 100dvh; --vv-offset-top: 0px; --keyboard-inset: 0px; }
 * .topbar {
 *   position: sticky; top: 0;
 *   padding-top: var(--safe-t, env(safe-area-inset-top, 0px)); // preview insets or device
 * }
 * .composer {
 *   position: fixed; left: 0; right: 0; bottom: 0;
 *   padding-bottom: max(var(--safe-b, env(safe-area-inset-bottom, 0px)), var(--keyboard-inset, 0px));
 * }
 * // Fullscreen overlays / sheets:
 * // Prefer inset:0 + overflow:hidden + inner flex center (see overlay-modal-center).
 * // Keyboard-aware alternative: top:var(--vv-offset-top); height:var(--vvh)
 * // but NEVER flex-center on the same node that has overflow:auto.
 *
 * Forbidden: position:fixed; top:0 / bottom:0 without safe-area / --keyboard-inset.
 * Forbidden: relying only on 100vh (use --vvh / 100dvh).
 * Forbidden: asymmetric overlay padding from safe-t only / safe-b only on short stages
 *   (use max(safe-t,safe-b) vertically — see overlay-modal-center).
 *
 * CJK vertical squeeze: do not use overflow-wrap:anywhere / word-break:break-all
 * on chips, toasts, or absolute bubbles. Those shrink min-content to 1ch.
 * Use overflow-wrap:break-word and size floats with 100vw (not 100% of a 72px anchor).
 * Host layout baseline remaps anywhere/break-all → break-word / normal.
 */

/** Keep focused inputs above the soft keyboard (iframe / WebView). Idempotent. */
function installKeyboardAssist() {
  // Runtime already injects the same bridge; this no-ops when __sepzokLayoutAssistInjected.
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true

  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vvh', `${window.innerHeight}px`)
      root.style.setProperty('--vv-offset-top', '0px')
      root.style.setProperty('--keyboard-inset', '0px')
      return
    }
    const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
    const open = inset > 0
    root.style.setProperty('--vvh', `${open ? vv.height : window.innerHeight}px`)
    root.style.setProperty('--vv-offset-top', open ? `${vv.offsetTop}px` : '0px')
    root.style.setProperty('--keyboard-inset', `${open ? inset : 0}px`)
    root.classList.toggle('keyboard-open', open)
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.visualViewport?.addEventListener('scroll', apply)
  window.addEventListener('resize', apply)
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement)) return
    if (!t.matches('input, textarea, select, [contenteditable="true"]')) return
    apply()
    window.setTimeout(() => {
      t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    }, 120)
  })
}

// Call once on startup when the app has text inputs or fixed bottom composers:
installKeyboardAssist()
