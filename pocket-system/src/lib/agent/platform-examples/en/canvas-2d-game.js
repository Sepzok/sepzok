/**
 * Sepzok platform example: Canvas 2D game loop
 * Source of truth for Agent tool read_platform_example id=canvas-2d-game
 *
 * Use when the chosen approach is DOM or Canvas 2D.
 * Do not start Three.js / WebGL / 3D unless the request needs 3D
 * (then Studio 3D games + webgl-scene-lite / webgl-game-loop).
 * Start/end sheets: overlay-modal-center. Landscape: set_meta preferredOrientation.
 */
var KEY = 'pocket.demo-canvas-2d.best'
function loadBest() {
  try {
    var n = parseInt(localStorage.getItem(KEY) || '0', 10)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch (e) { return 0 }
}
function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}
function mountCanvas2dGame(root) {
  var canvas = document.createElement('canvas')
  var ctx = canvas.getContext('2d')
  if (!ctx) { root.textContent = 'This environment cannot create Canvas 2D'; return }
  root.innerHTML = ''
  canvas.setAttribute('aria-label', '2D game stage')
  root.appendChild(canvas)
  var p = { x: 40, y: 80, w: 24, h: 24, vx: 0 }
  var coin = { x: 180, y: 70, w: 16, h: 16 }
  var score = 0, best = loadBest(), run = true, last = performance.now()
  canvas.width = root.clientWidth || 320
  canvas.height = Math.max(180, Math.round((canvas.width * 9) / 16))
  canvas.addEventListener('pointerdown', function (ev) {
    p.vx = ev.clientX - canvas.getBoundingClientRect().left < canvas.width / 2 ? -120 : 120
  })
  document.addEventListener('visibilitychange', function () {
    run = document.visibilityState === 'visible'
  })
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (run) {
      p.x = Math.max(0, Math.min(canvas.width - p.w, p.x + p.vx * dt))
      if (aabb(p, coin)) {
        score += 1
        if (score > best) { best = score; try { localStorage.setItem(KEY, String(best)) } catch (e) { /* quota */ } }
        coin.x = 24 + Math.random() * Math.max(8, canvas.width - 48)
      }
    }
    ctx.fillStyle = '#e8eef4'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#2b6cb0'; ctx.fillRect(p.x, p.y, p.w, p.h)
    ctx.fillStyle = '#c9a227'; ctx.fillRect(coin.x, coin.y, coin.w, coin.h)
    ctx.fillStyle = '#1a2332'; ctx.fillText('Score ' + score + '  Best ' + best, 8, 16)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
var app = document.getElementById('app')
if (app) mountCanvas2dGame(app)
