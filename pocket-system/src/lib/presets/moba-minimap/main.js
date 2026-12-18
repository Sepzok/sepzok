/**
 * Official template demo: moba-minimap
 * Polished mini lane-push — joystick, attack, juice FX, local stats
 *
 * Pattern:
 * 1) Canvas arena: hero, creeps, towers; joystick / tap to chase
 * 2) Attack button + auto-attack in range; hit flash + damage floaters
 * 3) Win = destroy enemy nexus; lose = hero dead or ally nexus down
 * 4) Stats under pocket-moba-minimap- (no network / keys)
 * Copy-to-use: after copy, storage is per app id.
 */
const PREFIX = 'pocket-moba-minimap-'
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
  }, 1800)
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

function dist(a, b) {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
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

let stats = loadJSON(KEYS.stats, { wins: 0, losses: 0, kills: 0, bestKills: 0 })
if (!stats || typeof stats !== 'object') stats = { wins: 0, losses: 0, kills: 0, bestKills: 0 }

let W = 720
let H = 360
let running = true
let paused = false
let over = null
let lastTs = 0
let spawnAcc = 0
let matchKills = 0
let matchDmg = 0
let firstRun = !loadJSON(KEYS.stats, null)

/** @type {any} */
let player
/** @type {any[]} */
let units
/** @type {{x:number,y:number}|null} */
let target = null
/** @type {{x:number,y:number}|null} */
let joyVec = null
let attackPulse = 0

const floaters = []
const flashes = []

function makeTower(team, x, y, hp, nexus) {
  return {
    kind: 'tower',
    team,
    x,
    y,
    r: nexus ? 22 : 16,
    hp,
    maxHp: hp,
    atk: nexus ? 12 : 8,
    range: nexus ? 90 : 70,
    cd: 0,
    nexus: !!nexus,
    flash: 0,
  }
}

function makeCreep(team, x, y, laneY) {
  return {
    kind: 'creep',
    team,
    x,
    y,
    r: 8,
    hp: 40,
    maxHp: 40,
    atk: 6,
    range: 36,
    speed: team === 'ally' ? 42 : -42,
    laneY,
    cd: 0,
    flash: 0,
  }
}

function spawnFloater(x, y, text, hit) {
  const layer = byId('fx-layer')
  if (!layer || !canvas) return
  const rect = canvas.getBoundingClientRect()
  const stage = byId('stage').getBoundingClientRect()
  const el = document.createElement('div')
  el.className = 'floater' + (hit ? ' hit' : '')
  el.textContent = text
  el.style.left = ((x / W) * rect.width + (rect.left - stage.left)) + 'px'
  el.style.top = ((y / H) * rect.height + (rect.top - stage.top) - 12) + 'px'
  layer.appendChild(el)
  setTimeout(() => el.remove(), 720)
}

function pulseHitFlash() {
  const layer = byId('fx-layer')
  if (!layer) return
  let flash = layer.querySelector('.hit-flash')
  if (!flash) {
    flash = document.createElement('div')
    flash.className = 'hit-flash'
    layer.appendChild(flash)
  }
  flash.classList.remove('is-on')
  void flash.offsetWidth
  flash.classList.add('is-on')
}

function resetGame() {
  over = null
  paused = false
  running = true
  target = null
  joyVec = null
  spawnAcc = 0
  matchKills = 0
  matchDmg = 0
  attackPulse = 0
  byId('overlay').hidden = true
  byId('btn-pause').textContent = '暂停'
  byId('score-pop').hidden = true
  byId('score-pop').classList.remove('is-on')
  player = {
    kind: 'hero',
    team: 'ally',
    x: 90,
    y: H / 2,
    r: 12,
    hp: 100,
    maxHp: 100,
    atk: 14,
    range: 48,
    speed: 110,
    cd: 0,
    flash: 0,
  }
  units = [
    player,
    makeTower('ally', 55, H / 2, 160, true),
    makeTower('ally', 180, H * 0.28, 90, false),
    makeTower('ally', 180, H * 0.72, 90, false),
    makeTower('enemy', W - 55, H / 2, 160, true),
    makeTower('enemy', W - 180, H * 0.28, 90, false),
    makeTower('enemy', W - 180, H * 0.72, 90, false),
  ]
  setStatus('摇杆推进，点攻击或点地图追击。拆敌方高地塔获胜。', 'ok')
  if (firstRun) {
    showToast('首局提示：先拆边塔，再推高地')
    firstRun = false
  }
  updateHud()
  setJoyKnob(0, 0)
}

function updateHud() {
  if (!player) return
  const enemyN = units.find((u) => u.kind === 'tower' && u.team === 'enemy' && u.nexus)
  const heroRatio = Math.max(0, player.hp / player.maxHp)
  const nexusHp = enemyN ? enemyN.hp : 0
  const nexusMax = enemyN ? enemyN.maxHp : 1
  byId('hp-hero').style.transform = 'scaleX(' + heroRatio + ')'
  byId('hp-nexus').style.transform = 'scaleX(' + Math.max(0, nexusHp / nexusMax) + ')'
  byId('hp-label').textContent = String(Math.max(0, Math.round(player.hp)))
  byId('enemy-label').textContent = String(Math.max(0, Math.round(nexusHp)))
}

function resize() {
  if (!canvas || !ctx) return
  const stage = canvas.parentElement
  const rect = stage.getBoundingClientRect()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const cssW = Math.max(320, rect.width)
  const cssH = Math.max(180, rect.height)
  const oldW = W
  const oldH = H
  canvas.style.width = cssW + 'px'
  canvas.style.height = cssH + 'px'
  canvas.width = Math.floor(cssW * dpr)
  canvas.height = Math.floor(cssH * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  W = cssW
  H = cssH
  if (player && oldW > 0 && oldH > 0) {
    const sx = W / oldW
    const sy = H / oldH
    for (const u of units) {
      u.x *= sx
      u.y *= sy
      if (u.laneY != null) u.laneY *= sy
    }
  }
}

function worldFromEvent(e) {
  const rect = canvas.getBoundingClientRect()
  const clientX = e.clientX ?? e.touches?.[0]?.clientX
  const clientY = e.clientY ?? e.touches?.[0]?.clientY
  return {
    x: ((clientX - rect.left) / rect.width) * W,
    y: ((clientY - rect.top) / rect.height) * H,
  }
}

function nearestEnemy(u) {
  let best = null
  let bestD = Infinity
  for (const o of units) {
    if (o.team === u.team || o.hp <= 0) continue
    const d = dist(u, o)
    if (d < bestD) {
      bestD = d
      best = o
    }
  }
  return best
}

function applyDamage(attacker, foe, amount) {
  foe.hp -= amount
  foe.flash = 0.18
  if (attacker === player) {
    matchDmg += amount
    spawnFloater(foe.x, foe.y - foe.r, '-' + Math.round(amount), true)
    if (amount >= 12) pulseHitFlash()
  }
  if (foe === player) {
    spawnFloater(foe.x, foe.y - foe.r, '-' + Math.round(amount), false)
    pulseHitFlash()
  }
  if (foe.hp <= 0) {
    foe.hp = 0
    if (foe.kind === 'creep' && foe.team === 'enemy' && attacker === player) {
      matchKills += 1
      stats.kills = (stats.kills | 0) + 1
      showScorePop('+' + matchKills + ' 击破')
    }
    if (foe === player) endGame(false)
    if (foe.kind === 'tower' && foe.nexus) endGame(foe.team === 'enemy')
  }
}

function tryAttack(u, dt) {
  u.cd = Math.max(0, u.cd - dt)
  const foe = nearestEnemy(u)
  if (!foe) return false
  if (dist(u, foe) <= u.range + foe.r) {
    if (u.cd <= 0) {
      const dmg = u.atk
      applyDamage(u, foe, dmg)
      u.cd = u.kind === 'hero' ? 0.35 : u.kind === 'tower' ? 0.7 : 0.55
    }
    return true
  }
  return false
}

function forceHeroAttack() {
  if (!running || paused || over || !player || player.hp <= 0) return
  const foe = nearestEnemy(player)
  if (!foe) {
    showToast('附近没有敌人')
    setStatus('附近没有敌人', 'error')
    return
  }
  if (dist(player, foe) > player.range + foe.r + 8) {
    target = { x: foe.x, y: foe.y }
    setStatus('追击中…', 'ok')
    attackPulse = 0.2
    return
  }
  if (player.cd > 0) {
    byId('btn-atk').classList.add('is-cool')
    setTimeout(() => byId('btn-atk').classList.remove('is-cool'), 200)
    return
  }
  applyDamage(player, foe, player.atk + 4)
  player.cd = 0.28
  attackPulse = 0.25
  setStatus('出手', 'ok')
}

function endGame(win) {
  if (over) return
  over = win ? 'win' : 'lose'
  running = false
  if (win) stats.wins = (stats.wins | 0) + 1
  else stats.losses = (stats.losses | 0) + 1
  stats.bestKills = Math.max(stats.bestKills | 0, matchKills)
  saveJSON(KEYS.stats, stats)
  byId('overlay').hidden = false
  byId('overlay-kicker').textContent = win ? '胜利' : '失败'
  byId('overlay-text').textContent = win ? '高地已被推倒' : '我方失守'
  byId('overlay-stats').textContent =
    '本局击破 ' +
    matchKills +
    ' · 输出 ' +
    Math.round(matchDmg) +
    ' · 累计 ' +
    stats.wins +
    ' 胜 / ' +
    stats.losses +
    ' 败'
  setStatus(win ? '敌方高地已破' : '我方失守', win ? 'ok' : 'error')
  showScorePop(win ? '胜利' : '再试一次')
  showToast(win ? '战绩已写入本机' : '可以点重开再战')
}

function spawnCreeps() {
  const lanes = [H * 0.28, H * 0.5, H * 0.72]
  for (const y of lanes) {
    units.push(makeCreep('ally', 120, y, y))
    units.push(makeCreep('enemy', W - 120, y, y))
  }
}

function update(dt) {
  if (!running || paused || over || !player) return
  spawnAcc += dt
  if (spawnAcc >= 4.5) {
    spawnAcc = 0
    spawnCreeps()
  }

  attackPulse = Math.max(0, attackPulse - dt)

  if (joyVec && (joyVec.x !== 0 || joyVec.y !== 0) && player.hp > 0) {
    target = null
    player.x += joyVec.x * player.speed * dt
    player.y += joyVec.y * player.speed * dt
  } else if (target && player.hp > 0) {
    const d = dist(player, target)
    if (d > 4) {
      const s = player.speed * dt
      player.x += ((target.x - player.x) / d) * Math.min(s, d)
      player.y += ((target.y - player.y) / d) * Math.min(s, d)
    } else {
      target = null
    }
  }
  player.x = Math.max(20, Math.min(W - 20, player.x))
  player.y = Math.max(20, Math.min(H - 20, player.y))
  tryAttack(player, dt)

  for (const u of units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt)
    if (u.hp <= 0 || u === player) continue
    if (u.kind === 'creep') {
      const attacking = tryAttack(u, dt)
      if (!attacking) {
        u.x += u.speed * dt
        u.y += (u.laneY - u.y) * Math.min(1, dt * 2)
      }
    } else if (u.kind === 'tower') {
      tryAttack(u, dt)
    }
  }

  units = units.filter((u) => {
    if (u.kind === 'hero') return true
    if (u.hp <= 0) return false
    if (u.kind === 'creep' && (u.x < -40 || u.x > W + 40)) return false
    return true
  })
  updateHud()
}

function draw() {
  if (!ctx) return
  const bg = cssVar('--color-paper', '#07101c')
  const lane = cssVar('--color-lane', '#1a2f4d')
  const ally = cssVar('--color-ally', '#3de0ff')
  const enemy = cssVar('--color-enemy', '#ff5d8f')
  const ink = cssVar('--color-ink', '#e8f1ff')

  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  for (const y of [H * 0.28, H * 0.5, H * 0.72]) {
    ctx.strokeStyle = lane
    ctx.lineWidth = 18
    ctx.beginPath()
    ctx.moveTo(40, y)
    ctx.lineTo(W - 40, y)
    ctx.stroke()
  }

  ctx.fillStyle = 'rgba(61,224,255,0.06)'
  ctx.fillRect(W * 0.45, 0, W * 0.1, H)

  if (target && player && player.hp > 0) {
    ctx.strokeStyle = ally
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.arc(target.x, target.y, 10, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  for (const u of units) {
    if (u.hp <= 0 && u.kind !== 'hero') continue
    const color = u.team === 'ally' ? ally : enemy
    if (u.flash > 0) {
      ctx.fillStyle = '#fff'
      ctx.globalAlpha = 0.35 + u.flash
    } else {
      ctx.fillStyle = color
      ctx.globalAlpha = 1
    }
    if (u.kind === 'tower') {
      ctx.fillRect(u.x - u.r, u.y - u.r, u.r * 2, u.r * 2)
      if (u.nexus) {
        ctx.strokeStyle = ink
        ctx.lineWidth = 2
        ctx.globalAlpha = 1
        ctx.strokeRect(u.x - u.r - 3, u.y - u.r - 3, u.r * 2 + 6, u.r * 2 + 6)
      }
    } else {
      ctx.beginPath()
      ctx.arc(u.x, u.y, u.r + (u === player && attackPulse > 0 ? 2 : 0), 0, Math.PI * 2)
      ctx.fill()
      if (u.kind === 'hero') {
        ctx.strokeStyle = ink
        ctx.lineWidth = 2
        ctx.globalAlpha = 1
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
    const bw = u.kind === 'tower' ? u.r * 2 : u.r * 2.2
    const ratio = Math.max(0, u.hp / u.maxHp)
    ctx.fillStyle = '#000'
    ctx.fillRect(u.x - bw / 2, u.y - u.r - 8, bw, 4)
    ctx.fillStyle = color
    ctx.fillRect(u.x - bw / 2, u.y - u.r - 8, bw * ratio, 4)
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

function onPointer(e) {
  if (over || paused || !canvas) return
  e.preventDefault()
  const p = worldFromEvent(e)
  target = p
  joyVec = null
  setJoyKnob(0, 0)
  let nearest = null
  let nd = Infinity
  for (const u of units) {
    if (u.team === 'ally' || u.hp <= 0) continue
    const d = dist(p, u)
    if (d < nd) {
      nd = d
      nearest = u
    }
  }
  if (nearest && nd < nearest.r + 28) {
    target = { x: nearest.x, y: nearest.y }
    setStatus('追击目标', 'ok')
  } else {
    setStatus('移动中', 'ok')
  }
}

function setJoyKnob(nx, ny) {
  const knob = byId('joy-knob')
  if (!knob) return
  const max = 28
  knob.style.transform = 'translate(' + nx * max + 'px,' + ny * max + 'px)'
}

function bindJoystick() {
  const joy = byId('joystick')
  const base = joy.querySelector('.joy-base')
  let active = false
  function read(e) {
    const rect = base.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const clientX = e.clientX ?? e.touches?.[0]?.clientX
    const clientY = e.clientY ?? e.touches?.[0]?.clientY
    let dx = clientX - cx
    let dy = clientY - cy
    const max = rect.width * 0.38
    const len = Math.hypot(dx, dy) || 1
    if (len > max) {
      dx = (dx / len) * max
      dy = (dy / len) * max
    }
    const nx = dx / max
    const ny = dy / max
    joyVec = { x: nx, y: ny }
    setJoyKnob(nx, ny)
  }
  function down(e) {
    if (over || paused) return
    active = true
    e.preventDefault()
    read(e)
  }
  function move(e) {
    if (!active) return
    e.preventDefault()
    read(e)
  }
  function up() {
    active = false
    joyVec = null
    setJoyKnob(0, 0)
  }
  base.addEventListener('pointerdown', down)
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', up)
  base.addEventListener('touchstart', down, { passive: false })
  window.addEventListener('touchmove', move, { passive: false })
  window.addEventListener('touchend', up)
}

installLayout()
if (canvas && ctx) {
  resize()
  resetGame()
  requestAnimationFrame(frame)
  window.addEventListener('resize', () => resize())
  canvas.addEventListener('pointerdown', onPointer)
  canvas.addEventListener(
    'touchstart',
    (e) => {
      onPointer(e.touches[0] || e)
    },
    { passive: false },
  )
  bindJoystick()
} else {
  setStatus('无法启动对局', 'error')
}

byId('btn-pause').onclick = () => {
  if (over) return
  paused = !paused
  byId('btn-pause').textContent = paused ? '继续' : '暂停'
  setStatus(paused ? '已暂停' : '继续作战', paused ? 'error' : 'ok')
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

byId('btn-atk').onclick = () => forceHeroAttack()
