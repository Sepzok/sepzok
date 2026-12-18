/**
 * Sepzok platform example: claimed keyboard must fit the IME slot
 * Source of truth for Agent tool read_platform_example id=ime-pad-fit
 * Host slot: default 280px, min 160, max 640. WebView is a fixed strip.
 *
 * Do not copy mobile-safe-layout / 100vh / 100dvh / min-height:var(--vvh).
 * html,body,#pad { height:100%; overflow:hidden }. Extra chrome stays inside.
 * setHeight matches the drawn pad (typically 220–320). Host clamps at 640.
 * status().surface === 'keyboard' (or window.__sepzokImeSurface): hide setup.
 * Action keys: read_platform_example id=ime-pad-chrome (same row height as letters).
 */
function padFitCss() {
  return [
    'html,body,#pad{height:100%;max-height:100%;min-height:0;overflow:hidden;margin:0}',
    '#pad{display:flex;flex-direction:column}',
    '[data-surface="keyboard"] .setup{display:none}',
  ].join('')
}

function applyPadFit(root) {
  var style = document.createElement('style')
  style.textContent = padFitCss()
  document.head.appendChild(style)
  if (root && !root.id) root.id = 'pad'
}

async function fitKeyboardSlot(px) {
  var height = Math.max(160, Math.min(640, px || 280))
  if (!sepzok || !sepzok.ime || typeof sepzok.ime.setHeight !== 'function') return height
  await sepzok.ime.setHeight({ px: height })
  return height
}

function isKeyboardSurface(status) {
  if (status && status.surface === 'keyboard') return true
  return typeof window !== 'undefined' && window.__sepzokImeSurface === 'keyboard'
}

void applyPadFit
void fitKeyboardSlot
void isKeyboardSurface
