/**
 * 打砖块 — Neon Arcade · pocket-brick-break-*
 */
const PREFIX = 'pocket-brick-break-'
const KEYS = { best: PREFIX + 'bestLevel' }

function byId(id) { return document.getElementById(id) }
let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2000)
}

function loadBest() {
  try { return Math.max(1, Number(localStorage.getItem(KEYS.best)) || 1) } catch { return 1 }
}
function saveBest(n) {
  try { localStorage.setItem(KEYS.best, String(n)); return true }
  catch { showToast('本地保存失败'); return false }
}

const canvas = byId('stage')
const ctx = canvas.getContext('2d')
const W = canvas.width
const H = canvas.height

let level = 1
let lives = 3
let best = loadBest()
let paused = false
let running = false
let bricks = []
let paddle = { x: W / 2 - 42, y: H - 36, w: 84, h: 12 }
let ball = { x: W / 2, y: H - 56, r: 7, vx: 0, vy: 0 }
let lastTs = 0
let raf = 0

function brickLayout(lv) {
  const rows = Math.min(8, 3 + Math.floor((lv - 1) / 2))
  const cols = 8
  const gap = 4
  const top = 48
  const bw = (W - gap * (cols + 1)) / cols
  const bh = 16
  const out = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (lv > 2 && r === 1 && c % 3 === 1) continue // gaps for variety
      out.push({
        x: gap + c * (bw + gap),
        y: top + r * (bh + gap),
        w: bw,
        h: bh,
        hp: 1 + (lv >= 4 && r < 2 ? 1 : 0),
        hue: 160 + r * 18 + (c % 3) * 8,
      })
    }
  }
  return out
}

function resetBall(serve) {
  ball.x = paddle.x + paddle.w / 2
  ball.y = paddle.y - ball.r - 2
  if (serve) {
    const speed = 220 + Math.min(120, (level - 1) * 18)
    const angle = (-Math.PI / 2) + (Math.random() * 0.6 - 0.3)
    ball.vx = Math.cos(angle) * speed
    ball.vy = Math.sin(angle) * speed
    running = true
    byId('status').textContent = '清掉砖块'
  } else {
    ball.vx = 0
    ball.vy = 0
    running = false
    byId('status').textContent = '点场地发球 · 拖动挡板'
  }
}

function startLevel(lv) {
  level = lv
  bricks = brickLayout(level)
  paddle.w = Math.max(56, 90 - (level - 1) * 3)
  resetBall(false)
  renderHud()
}

function renderHud() {
  byId('level').textContent = String(level)
  byId('lives').textContent = String(lives)
  byId('best').textContent = String(best)
}

function loseLife() {
  lives -= 1
  renderHud()
  if (lives <= 0) {
    running = false
    byId('status').textContent = '游戏结束 · 点重开'
    showToast('结束 · 最高关 ' + best)
    return
  }
  resetBall(false)
  showToast('还剩 ' + lives + ' 命')
}

function clearLevel() {
  if (level + 1 > best) {
    best = level + 1
    saveBest(best)
  }
  showToast('过关')
  startLevel(level + 1)
}

function draw() {
  ctx.fillStyle = '#070d18'
  ctx.fillRect(0, 0, W, H)
  // subtle grid
  ctx.strokeStyle = 'rgba(61,224,197,0.06)'
  ctx.lineWidth = 1
  for (let x = 0; x < W; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke()
  }
  for (const b of bricks) {
    const alpha = b.hp > 1 ? 1 : 0.85
    ctx.fillStyle = `hsla(${b.hue}, 70%, ${b.hp > 1 ? 55 : 48}%, ${alpha})`
    ctx.beginPath()
    const r = 4
    ctx.roundRect(b.x, b.y, b.w, b.h, r)
    ctx.fill()
  }
  ctx.fillStyle = '#3de0c5'
  ctx.fillRect(paddle.x, paddle.y, paddle.w, paddle.h)
  ctx.beginPath()
  ctx.fillStyle = '#e8f0ff'
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2)
  ctx.fill()
}

function step(dt) {
  if (!running || paused) return
  ball.x += ball.vx * dt
  ball.y += ball.vy * dt
  if (ball.x - ball.r < 0) { ball.x = ball.r; ball.vx *= -1 }
  if (ball.x + ball.r > W) { ball.x = W - ball.r; ball.vx *= -1 }
  if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy *= -1 }
  if (ball.y - ball.r > H) { loseLife(); return }

  // paddle
  if (
    ball.vy > 0 &&
    ball.y + ball.r >= paddle.y &&
    ball.y - ball.r <= paddle.y + paddle.h &&
    ball.x >= paddle.x &&
    ball.x <= paddle.x + paddle.w
  ) {
    const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2)
    const speed = Math.hypot(ball.vx, ball.vy)
    const angle = -Math.PI / 2 + hit * 0.9
    ball.vx = Math.cos(angle) * speed
    ball.vy = Math.sin(angle) * speed
    ball.y = paddle.y - ball.r - 0.5
  }

  for (let i = bricks.length - 1; i >= 0; i--) {
    const b = bricks[i]
    if (
      ball.x + ball.r < b.x ||
      ball.x - ball.r > b.x + b.w ||
      ball.y + ball.r < b.y ||
      ball.y - ball.r > b.y + b.h
    ) continue
    // side vs top/bottom
    const overlapX = Math.min(ball.x + ball.r - b.x, b.x + b.w - (ball.x - ball.r))
    const overlapY = Math.min(ball.y + ball.r - b.y, b.y + b.h - (ball.y - ball.r))
    if (overlapX < overlapY) ball.vx *= -1
    else ball.vy *= -1
    b.hp -= 1
    if (b.hp <= 0) bricks.splice(i, 1)
    break
  }
  if (!bricks.length) clearLevel()
}

function loop(ts) {
  const dt = Math.min(0.033, (ts - lastTs) / 1000 || 0.016)
  lastTs = ts
  step(dt)
  draw()
  raf = requestAnimationFrame(loop)
}

function setPaddleFromClientX(clientX) {
  const rect = canvas.getBoundingClientRect()
  const x = ((clientX - rect.left) / rect.width) * W
  paddle.x = Math.max(0, Math.min(W - paddle.w, x - paddle.w / 2))
  if (!running) {
    ball.x = paddle.x + paddle.w / 2
  }
}

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId)
  setPaddleFromClientX(e.clientX)
  if (!running && lives > 0 && !paused) resetBall(true)
})
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons === 0 && e.pointerType === 'mouse') return
  setPaddleFromClientX(e.clientX)
})

byId('btn-pause').addEventListener('click', () => {
  if (lives <= 0) return
  paused = !paused
  byId('btn-pause').textContent = paused ? '继续' : '暂停'
  byId('status').textContent = paused ? '已暂停' : (running ? '清掉砖块' : '点场地发球')
})
byId('btn-new').addEventListener('click', () => {
  lives = 3
  paused = false
  byId('btn-pause').textContent = '暂停'
  startLevel(1)
  showToast('重开')
})

startLevel(1)
renderHud()
draw()
raf = requestAnimationFrame(loop)
