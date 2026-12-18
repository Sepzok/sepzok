/**
 * Sepzok platform example: preferredOrientation (force landscape like native games)
 * Source of truth for Agent tool read_platform_example id=preferred-orientation
 *
 * Host applies landscape lock only in the standalone / landscape layer
 * (installed app: Activity lock; web: a real 844×390 rectangle, not CSS
 * rotate of the whole page). System back peels to the portrait
 * workbench gate with an Open landscape control — do not re-lock in workbench.
 * Studio preview uses the same landscape rectangle inside the device frame.
 * Studio edit chrome stays portrait (do not lock the host while modifying).
 * Light apps MUST NOT tell users to enable system auto-rotate, and MUST NOT
 * call screen.orientation.lock inside the sandbox iframe (unsupported).
 *
 * REQUIRED (Studio Agent tool — not app JS):
 *   set_meta({ preferredOrientation: 'landscape' })
 * Clear / follow device: set_meta({ preferredOrientation: 'any' }) or omit.
 * Also valid: 'portrait'
 *
 * App code: lay out for a landscape stage (wider than tall). Host gives the
 * iframe a landscape rectangle; design CSS/canvas against that size
 * (often short height ≈ min(innerWidth, innerHeight), e.g. ~390px).
 *
 * Start / pause sheets: read overlay-modal-center — short stages clip classic
 * flex+overflow:auto modals. Do NOT try to patch host #root / --vvh (host-only).
 */

/** Logical stage size after host force-landscape (use for canvas / game world). */
function getLandscapeStageSize() {
  const w = Math.max(window.innerWidth, window.innerHeight)
  const h = Math.min(window.innerWidth, window.innerHeight)
  return { width: w, height: h }
}

function mountLandscapeGame(root) {
  const stage = getLandscapeStageSize()
  root.innerHTML = ''
  root.style.cssText =
    'margin:0;width:100%;height:100%;min-height:100dvh;display:flex;' +
    'align-items:center;justify-content:center;background:#0b1220;color:#e8eefc;' +
    'font-family:system-ui,sans-serif;'

  const panel = document.createElement('div')
  panel.style.cssText =
    'width:min(920px,96vw);aspect-ratio:16/9;max-height:90dvh;' +
    'border:1px solid #334155;border-radius:12px;display:grid;' +
    'place-items:center;background:#111827;'
  panel.innerHTML =
    '<div style="text-align:center;padding:16px">' +
    '<div style="font-size:1.25rem;margin-bottom:8px">Landscape stage</div>' +
    '<div style="opacity:.75;font-size:.9rem">stage ' +
    stage.width +
    '×' +
    stage.height +
    ' — use set_meta preferredOrientation=landscape; do not ask the user to change system rotation</div>' +
    '</div>'
  root.appendChild(panel)

  window.addEventListener('resize', () => {
    const next = getLandscapeStageSize()
    const label = panel.querySelector('div[style*="opacity"]')
    if (label) {
      label.textContent =
        'stage ' +
        next.width +
        '×' +
        next.height +
        ' — use set_meta preferredOrientation=landscape; do not ask the user to change system rotation'
    }
  })
}

// index.html body: <div id="app"></div>
const app = document.getElementById('app')
if (app) mountLandscapeGame(app)
