/**
 * Sepzok platform example: fullscreen start/end modal centered on short stages
 * Source of truth for Agent tool read_platform_example id=overlay-modal-center
 *
 * SCOPE (light-app CSS inside the sandbox iframe):
 * - Start / pause / result sheets that must stay on-screen on phone landscape
 *   (logical stage is often ~844×390 — short height).
 * - Also Studio portrait preview when the sheet is taller than the frame.
 *
 * OUT OF SCOPE:
 * - Sepzok host shell (`index.css` / `#root` / CSS force-landscape). Apps cannot
 *   and must not try to patch host orientation CSS.
 * - Soft-keyboard composer bars → use mobile-safe-layout instead.
 *
 * FORBIDDEN (classic clip-below-fold):
 * - Same element: display:flex; align-items:center; overflow:auto
 * - Asymmetric overlay padding only from safe-t on top and safe-b on bottom
 *   (notch 59 vs home 21 shifts the flex midpoint down).
 * - Relying on min-height:100dvh for the modal stage on landscape games.
 *
 * REQUIRED pattern:
 * - Overlay: position:fixed; inset:0; overflow:hidden; flex column; symmetric pad
 * - Inner center: flex:1; min-height:0; flex center
 * - Panel: max-height:100%; column flex; body scrolls; actions pinned
 */

var css = [
  ':root{--safe-t:var(--pocket-preview-safe-t,env(safe-area-inset-top,0px));--safe-b:var(--pocket-preview-safe-b,env(safe-area-inset-bottom,0px));',
  '--safe-l:env(safe-area-inset-left,0px);--safe-r:env(safe-area-inset-right,0px)}',
  '.overlay{position:fixed;inset:0;z-index:5;box-sizing:border-box;display:flex;',
  'flex-direction:column;overflow:hidden;',
  /* symmetric: max(top,bottom) / max(left,right) — keeps optical center */
  'padding:max(12px,var(--safe-t),var(--safe-b)) max(12px,var(--safe-r),var(--safe-l));',
  'background:rgba(3,8,7,.84)}',
  '.overlay[hidden]{display:none!important}',
  '.overlay-center{flex:1 1 auto;min-height:0;width:100%;display:flex;',
  'align-items:center;justify-content:center}',
  '.panel{width:min(440px,100%);max-height:100%;min-height:0;display:flex;',
  'flex-direction:column;overflow:hidden;border-radius:18px;',
  'background:#0e1612;color:#eef3ef;padding:16px}',
  '.panel-body{flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch}',
  '.panel-actions{flex:0 0 auto;padding-top:10px}',
  '.btn{display:block;width:100%;min-height:44px;border:0;border-radius:12px;',
  'background:#2bb896;color:#041016;font-weight:700}',
].join('')

function mountOverlayDemo(root) {
  var style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)
  root.innerHTML =
    '<div id="start" class="overlay">' +
    '<div class="overlay-center"><div class="panel">' +
    '<div class="panel-body"><h1 style="margin:0 0 8px;font-size:1.25rem">Start panel</h1>' +
    '<p style="margin:0;opacity:.7;font-size:.85rem">Short landscape stages must still show the buttons</p></div>' +
    '<div class="panel-actions"><button type="button" class="btn" id="go">Start</button></div>' +
    '</div></div></div>'
}

var app = document.getElementById('app')
if (app) mountOverlayDemo(app)
