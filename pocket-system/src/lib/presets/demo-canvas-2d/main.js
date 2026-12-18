/**
 * 平面小游戏 — canvas-2d-game
 * storage: sepzap-demo-canvas-2d-best
 */
var KEY = 'pocket-demo-canvas-2d-best'

function loadBest() {
  try {
    var n = parseInt(localStorage.getItem(KEY) || '0', 10)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch (e) { return 0 }
}
function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

var root = document.getElementById('stage')
var pill = document.getElementById('score-pill')
var canvas = document.createElement('canvas')
var ctx = canvas.getContext('2d')
if (!ctx) {
  root.textContent = '当前环境无法创建 Canvas 2D'
} else {
  canvas.setAttribute('aria-label', '2D 游戏舞台')
  root.appendChild(canvas)
  var p = { x: 40, y: 80, w: 24, h: 24, vx: 0 }
  var coin = { x: 180, y: 70, w: 16, h: 16 }
  var score = 0
  var best = loadBest()
  var run = true
  var last = performance.now()
  function size() {
    canvas.width = root.clientWidth || 320
    canvas.height = Math.max(180, Math.round((canvas.width * 9) / 16))
    p.y = Math.round(canvas.height * 0.55)
    coin.y = Math.round(canvas.height * 0.48)
  }
  size()
  window.addEventListener('resize', size)
  canvas.addEventListener('pointerdown', function (ev) {
    p.vx = ev.clientX - canvas.getBoundingClientRect().left < canvas.width / 2 ? -140 : 140
  })
  document.addEventListener('visibilitychange', function () {
    run = document.visibilityState === 'visible'
  })
  function paintScore() {
    pill.textContent = '分 ' + score + ' · 最高 ' + best
  }
  paintScore()
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (run) {
      p.x = Math.max(0, Math.min(canvas.width - p.w, p.x + p.vx * dt))
      if (aabb(p, coin)) {
        score += 1
        if (score > best) {
          best = score
          try { localStorage.setItem(KEY, String(best)) } catch (e) {}
        }
        coin.x = 24 + Math.random() * Math.max(8, canvas.width - 48)
        paintScore()
      }
    }
    ctx.fillStyle = '#e8eef4'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#2b6cb0'
    ctx.fillRect(p.x, p.y, p.w, p.h)
    ctx.fillStyle = '#c9a227'
    ctx.fillRect(coin.x, coin.y, coin.w, coin.h)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
