/**
 * 等待小游戏 — 跑跳躲石头
 * storage: sepzap-demo-wait-pet-best
 */
var KEY = 'sepzap-demo-wait-pet-best'
var GROUND = 0
var JUMP_VY = 320
var GRAVITY = 900
var SPEED_BASE = 90
var SPEED_MAX = 160
var LANE_W = 200
var HIT_PAD = 4
var BODY_X = 16
var BODY_W = 32
var BODY_H = 32
var ROCK_W = 12
var ROCK_H = 18

function loadBest() {
  try {
    var n = parseInt(localStorage.getItem(KEY) || '0', 10)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch (e) {
    return 0
  }
}

function saveBest(n) {
  try {
    localStorage.setItem(KEY, String(n))
  } catch (e) {}
}

function initialLane() {
  return {
    phase: 'running',
    y: GROUND,
    vy: 0,
    obstacleX: LANE_W + 24,
    score: 0,
    scored: false,
  }
}

function canJump(s) {
  return s.phase === 'running' && s.y <= GROUND + 0.01 && s.vy <= 0
}

function applyJump(s) {
  if (s.phase === 'dead') return initialLane()
  if (!canJump(s)) return s
  return Object.assign({}, s, { vy: JUMP_VY })
}

function obstacleSpeed(score) {
  return Math.min(SPEED_MAX, SPEED_BASE + Math.max(0, score) * 4)
}

function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by
}

function hits(s) {
  var pad = HIT_PAD
  return overlap(
    BODY_X + pad,
    s.y + pad,
    Math.max(1, BODY_W - pad * 2),
    Math.max(1, BODY_H - pad * 2),
    s.obstacleX + pad,
    GROUND + pad,
    Math.max(1, ROCK_W - pad * 2),
    Math.max(1, ROCK_H - pad * 2),
  )
}

function step(s, dtSec) {
  if (s.phase === 'dead') return s
  var dt = Math.max(0, Math.min(0.05, dtSec))
  var y = s.y
  var vy = s.vy
  var obstacleX = s.obstacleX
  var score = s.score
  var scored = s.scored
  vy -= GRAVITY * dt
  y += vy * dt
  if (y <= GROUND) {
    y = GROUND
    vy = 0
  }
  obstacleX -= obstacleSpeed(score) * dt
  if (obstacleX + ROCK_W < BODY_X && !scored) {
    score += 1
    scored = true
  }
  if (obstacleX < -ROCK_W - 8) {
    obstacleX = LANE_W + 40 + (score % 4) * 16
    scored = false
  }
  var next = {
    phase: 'running',
    y: y,
    vy: vy,
    obstacleX: obstacleX,
    score: score,
    scored: scored,
  }
  if (hits(next)) {
    return Object.assign({}, next, { phase: 'dead', vy: 0 })
  }
  return next
}

var root = document.getElementById('stage')
var pill = document.getElementById('score-pill')
var canvas = document.createElement('canvas')
var ctx = canvas.getContext('2d')
if (!ctx) {
  root.textContent = '当前环境无法创建 Canvas 2D'
} else {
  canvas.setAttribute('aria-label', '等待小游戏舞台')
  root.appendChild(canvas)
  var lane = initialLane()
  var best = loadBest()
  var run = true
  var last = performance.now()

  function size() {
    canvas.width = root.clientWidth || 320
    canvas.height = Math.max(140, Math.round((canvas.width * 9) / 28))
  }
  size()
  window.addEventListener('resize', size)

  function paintScore() {
    var label = '分 ' + lane.score + ' · 最高 ' + best
    if (lane.phase === 'dead') label = '撞到了 · ' + label + ' · 点一下再来'
    pill.textContent = label
  }
  paintScore()

  function onTap() {
    lane = applyJump(lane)
    paintScore()
  }
  canvas.addEventListener('pointerdown', onTap)
  root.addEventListener('keydown', function (ev) {
    if (ev.key === ' ' || ev.key === 'Enter') {
      ev.preventDefault()
      onTap()
    }
  })
  document.addEventListener('visibilitychange', function () {
    run = document.visibilityState === 'visible'
  })

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (run) {
      var prevScore = lane.score
      lane = step(lane, dt)
      if (lane.score > best) {
        best = lane.score
        saveBest(best)
      }
      if (lane.score !== prevScore || lane.phase === 'dead') paintScore()
    }
    var w = canvas.width
    var h = canvas.height
    var groundY = h - 28
    var scale = Math.min(w / LANE_W, (h - 40) / 80)
    ctx.fillStyle = '#e8eef4'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#c5d0dc'
    ctx.fillRect(0, groundY, w, 28)
    var faceX = 24 * scale
    var faceY = groundY - (BODY_H + lane.y) * scale
    ctx.fillStyle = lane.phase === 'dead' ? '#a0a8b0' : '#2b6cb0'
    ctx.fillRect(faceX, faceY, BODY_W * scale, BODY_H * scale)
    var rockX = (lane.obstacleX / LANE_W) * (w - 48) + 24
    var rockY = groundY - ROCK_H * scale
    ctx.fillStyle = '#6b7280'
    ctx.fillRect(rockX, rockY, ROCK_W * scale, ROCK_H * scale)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
