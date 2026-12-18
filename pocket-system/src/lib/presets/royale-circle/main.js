/**
 * Official template demo: royale-circle
 * Polished shrinking-zone survival vs local bots
 *
 * Pattern:
 * 1) Touch-drag to move; stay inside safe circle
 * 2) Zone shrinks with warn flash; bots die outside → score pop + ripples
 * 3) Last standing wins; stats under pocket-royale-circle-
 * Copy-to-use: after copy, storage is per app id.
 */
const PREFIX = 'pocket-royale-circle-'
const KEYS = { stats: PREFIX + 'stats' }

function byId(id) {
  return document.getElementById(id)
}

function setStatus(text, kind) {
  const el = byId('status')
  if (!el) return
  el.textContent = text || ''
  el.classList.toggle('error', kind === 'error')
  el.classList.toggle('ok', kind === 'ok')
}

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false
  el.textContent = msg
  el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    el.classList.remove('is-on')
    setTimeout(() => {
      el.hidden = true
    }, 220)
  }, 1700)
}

let scorePopTimer = null
function showScorePop(text) {
  const el = byId('score-pop')
  if (!el) return
  el.hidden = false
  el.textContent = text
  el.classList.remove('is-on')
  void el.offsetWidth
  el.classList.add('is-on')
  if (scorePopTimer) clearTimeout(scorePopTimer)
  scorePopTimer = setTimeout(() => {
    el.classList.remove('is-on')
    setTimeout(() => {
      el.hidden = true
    }, 280)
  }, 700)
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    setStatus('本地保存失败（空间不足或隐私模式）', 'error')
    showToast('本地保存失败')
    return false
  }
}

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

function rand(a, b) {
  return a + Math.random() * (b - a)
}

function installLayout() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    root.style.setProperty('--vvh', (vv ? vv.height : window.innerHeight) + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.addEventListener('resize', apply)
}

const canvas = byId('game')
const ctx = canvas ? canvas.getContext('2d') : null
if (!canvas || !ctx) {
  byId('empty-banner').hidden = false
  setStatus('画布不可用', 'error')
}

let stats = loadJSON(KEYS.stats, { wins: 0, losses: 0, eliminations: 0, bestAlive: 0 })
if (!stats || typeof stats !== 'object') {
  stats = { wins: 0, losses: 0, eliminations: 0, bestAlive: 0 }
}

let W = 400
let H = 400
let over = null
let paused = false
let lastTs = 0
let pointer = null
let matchElims = 0
let firstRun = !loadJSON(KEYS.stats, null)
let warnCooldown = 0

/** @type {any} */
let player
/** @type {any[]} */
let bots
/** @type {any} */
let zone
/** @type {any[]} */
let ripples = []

function resetGame() {
  over = null
  paused = false
  pointer = null
  matchElims = 0
  warnCooldown = 0
  ripples = []
  byId('overlay').hidden = true
  byId('btn-pause').textContent = '暂停'
  byId('score-pop').hidden = true
  byId('score-pop').classList.remove('is-on')
  byId('warn-flash').classList.remove('is-on')

  const side = Math.min(W, H)
  zone = {
    cx: side / 2,
    cy: side / 2,
    r: side * 0.42,
    targetR: side * 0.42,
    shrinkTimer: 0,
  }
  player = {
    x: side * 0.5,
    y: side * 0.62,
    r: 10,
    hp: 100,
    maxHp: 100,
    speed: 130,
    alive: true,
  }
  bots = []
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2
    bots.push({
      x: zone.cx + Math.cos(ang) * zone.r * 0.55,
      y: zone.cy + Math.sin(ang) * zone.r * 0.55,
      r: 9,
      hp: 70,
      speed: rand(70, 105),
      alive: true,
      drift: rand(0, Math.PI * 2),
    })
  }
  setStatus('拖动移动，留在金圈内。', 'ok')
  if (firstRun) {
    showToast('毒圈会收缩——提前往中心走')
    firstRun = false
  }
  syncHud()
}

function resize() {
  if (!canvas || !ctx) return
  const stage = canvas.parentElement
  const rect = stage.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const side = Math.max(260, Math.min(rect.width, rect.height || rect.width))
  const scaleX = side / W
  const scaleY = side / H
  canvas.style.width = side + 'px'
  canvas.style.height = side + 'px'
  canvas.width = Math.floor(side * dpr)
  canvas.height = Math.floor(side * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (player) {
    player.x *= side / W
    player.y *= side / H
    zone.cx *= side / W
    zone.cy *= side / H
    zone.r *= Math.min(scaleX, scaleY)
    zone.targetR *= Math.min(scaleX, scaleY)
    for (const b of bots) {
      b.x *= side / W
      b.y *= side / H
    }
    for (const r of ripples) {
      r.x *= side / W
      r.y *= side / H
    }
  }
  W = side
  H = side
}

function syncHud() {
  const aliveBots = bots.filter((b) => b.alive).length
  const alive = (player.alive ? 1 : 0) + aliveBots
  byId('alive').textContent = String(alive)
  byId('zone').textContent = Math.round(zone.r) + 'px'
  byId('hp').textContent = String(Math.max(0, Math.round(player.hp)))
  byId('hp-fill').style.transform = 'scaleX(' + Math.max(0, player.hp / player.maxHp) + ')'
}

function inZone(e) {
  return Math.hypot(e.x - zone.cx, e.y - zone.cy) <= zone.r
}

function triggerWarnFlash() {
  const el = byId('warn-flash')
  if (!el) return
  el.classList.remove('is-on')
  void el.offsetWidth
  el.classList.add('is-on')
}

function spawnRipple(x, y) {
  ripples.push({ x, y, r: 6, life: 0.85, max: 42 })
}

function eliminateBot(b) {
  if (!b.alive) return
  b.alive = false
  b.hp = 0
  matchElims += 1
  stats.eliminations = (stats.eliminations | 0) + 1
  spawnRipple(b.x, b.y)
  showScorePop('淘汰 +1')
  setStatus('一名对手倒下', 'ok')
}

function endGame(win) {
  if (over) return
  over = win ? 'win' : 'lose'
  if (win) stats.wins = (stats.wins | 0) + 1
  else stats.losses = (stats.losses | 0) + 1
  const peak = 1 + bots.length
  stats.bestAlive = Math.max(stats.bestAlive | 0, peak - matchElims)
  saveJSON(KEYS.stats, stats)
  byId('overlay').hidden = false
  byId('overlay-kicker').textContent = win ? '胜利' : '淘汰'
  byId('overlay-text').textContent = win ? '你是最后存活者' : '你被毒圈或撞击淘汰'
  byId('overlay-stats').textContent =
    '本局淘汰 ' +
    matchElims +
    ' · 累计 ' +
    stats.wins +
    ' 胜 / ' +
    stats.losses +
    ' 败 · 总淘汰 ' +
    (stats.eliminations | 0)
  setStatus(win ? '你是最后存活者' : '你被毒圈或对局淘汰', win ? 'ok' : 'error')
  showScorePop(win ? '吃鸡' : '再来')
  showToast(win ? '战绩已保存' : '点再来一局继续')
}

function update(dt) {
  if (over || paused) return

  zone.shrinkTimer += dt
  warnCooldown = Math.max(0, warnCooldown - dt)
  if (zone.shrinkTimer > 3.2) {
    zone.shrinkTimer = 0
    zone.targetR = Math.max(36, zone.targetR * 0.78)
    zone.cx += rand(-18, 18)
    zone.cy += rand(-18, 18)
    zone.cx = Math.max(zone.targetR, Math.min(W - zone.targetR, zone.cx))
    zone.cy = Math.max(zone.targetR, Math.min(H - zone.targetR, zone.cy))
    setStatus('毒圈收缩！', 'error')
    triggerWarnFlash()
    showToast('毒圈收缩')
    warnCooldown = 0.5
  }
  zone.r += (zone.targetR - zone.r) * Math.min(1, dt * 0.55)

  if (player.alive && pointer) {
    const dx = pointer.x - player.x
    const dy = pointer.y - player.y
    const d = Math.hypot(dx, dy) || 1
    const step = player.speed * dt
    player.x += (dx / d) * Math.min(step, d)
    player.y += (dy / d) * Math.min(step, d)
  }
  player.x = Math.max(player.r, Math.min(W - player.r, player.x))
  player.y = Math.max(player.r, Math.min(H - player.r, player.y))

  if (player.alive && !inZone(player)) {
    player.hp -= 22 * dt
    if (warnCooldown <= 0) {
      triggerWarnFlash()
      warnCooldown = 0.9
      setStatus('你在毒圈外！', 'error')
    }
    if (player.hp <= 0) {
      player.hp = 0
      player.alive = false
      endGame(false)
    }
  }

  for (const b of bots) {
    if (!b.alive) continue
    b.drift += dt * 1.2
    const tx = zone.cx + Math.cos(b.drift) * zone.r * 0.35
    const ty = zone.cy + Math.sin(b.drift * 0.9) * zone.r * 0.35
    const dx = tx - b.x
    const dy = ty - b.y
    const d = Math.hypot(dx, dy) || 1
    b.x += (dx / d) * b.speed * dt
    b.y += (dy / d) * b.speed * dt
    if (!inZone(b)) {
      b.hp -= 28 * dt
      if (b.hp <= 0) eliminateBot(b)
    }
    if (player.alive && b.alive) {
      const pd = Math.hypot(b.x - player.x, b.y - player.y)
      if (pd < b.r + player.r) {
        player.hp -= 8 * dt
        if (player.hp <= 0) {
          player.hp = 0
          player.alive = false
          endGame(false)
        }
      }
    }
  }

  for (const r of ripples) {
    r.r += 60 * dt
    r.life -= dt * 1.4
  }
  ripples = ripples.filter((r) => r.life > 0)

  const aliveBots = bots.filter((b) => b.alive).length
  if (player.alive && aliveBots === 0) endGame(true)
  syncHud()
}

function draw() {
  if (!ctx) return
  const paper = cssVar('--color-paper', '#1a120e')
  const danger = cssVar('--color-danger', '#d4543c')
  const safe = cssVar('--color-safe', '#f0c27a')
  const botC = cssVar('--color-bot', '#8aa0b8')
  const playerC = cssVar('--color-player', '#f4f0e8')
  const accent = cssVar('--color-accent', '#e87a3a')

  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  ctx.fillStyle = danger
  ctx.globalAlpha = 0.22
  ctx.fillRect(0, 0, W, H)
  ctx.globalAlpha = 1

  ctx.beginPath()
  ctx.fillStyle = paper
  ctx.arc(zone.cx, zone.cy, zone.r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = safe
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.beginPath()
  ctx.strokeStyle = accent
  ctx.globalAlpha = 0.45
  ctx.setLineDash([6, 6])
  ctx.arc(zone.cx, zone.cy, zone.targetR, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.globalAlpha = 1

  for (const r of ripples) {
    ctx.beginPath()
    ctx.strokeStyle = safe
    ctx.globalAlpha = Math.max(0, r.life)
    ctx.lineWidth = 2
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  for (const b of bots) {
    if (!b.alive) continue
    ctx.beginPath()
    ctx.fillStyle = botC
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
    ctx.fill()
  }

  if (player.alive) {
    ctx.beginPath()
    ctx.fillStyle = playerC
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = accent
    ctx.lineWidth = 2
    ctx.stroke()
  }

  if (pointer && player.alive) {
    ctx.beginPath()
    ctx.strokeStyle = safe
    ctx.globalAlpha = 0.5
    ctx.moveTo(player.x, player.y)
    ctx.lineTo(pointer.x, pointer.y)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
}

function frame(ts) {
  if (!lastTs) lastTs = ts
  const dt = Math.min(0.05, (ts - lastTs) / 1000)
  lastTs = ts
  update(dt)
  draw()
  requestAnimationFrame(frame)
}

function pointFromEvent(e) {
  const rect = canvas.getBoundingClientRect()
  const clientX = e.clientX ?? e.touches?.[0]?.clientX
  const clientY = e.clientY ?? e.touches?.[0]?.clientY
  return {
    x: ((clientX - rect.left) / rect.width) * W,
    y: ((clientY - rect.top) / rect.height) * H,
  }
}

installLayout()
if (canvas && ctx) {
  resize()
  resetGame()
  requestAnimationFrame(frame)
  window.addEventListener('resize', resize)

  function onDown(e) {
    if (over || paused) return
    e.preventDefault()
    pointer = pointFromEvent(e)
  }
  function onMove(e) {
    if (!pointer) return
    e.preventDefault()
    pointer = pointFromEvent(e)
  }
  function onUp() {
    pointer = null
  }

  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  canvas.addEventListener('pointerleave', onUp)
  canvas.addEventListener('touchstart', (e) => onDown(e), { passive: false })
  canvas.addEventListener('touchmove', (e) => onMove(e), { passive: false })
  canvas.addEventListener('touchend', onUp)
} else {
  setStatus('无法启动对局', 'error')
}

byId('btn-pause').onclick = () => {
  if (over) return
  paused = !paused
  byId('btn-pause').textContent = paused ? '继续' : '暂停'
  setStatus(paused ? '已暂停' : '继续求生', paused ? 'error' : 'ok')
  showToast(paused ? '已暂停' : '继续')
}

byId('btn-restart').onclick = () => {
  resize()
  resetGame()
  showToast('已重开')
}

byId('btn-again').onclick = () => {
  resize()
  resetGame()
}
