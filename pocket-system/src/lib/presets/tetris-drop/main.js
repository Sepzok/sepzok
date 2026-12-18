/**
 * 方块落 — 标准 10×20、七袋随机、消行计分、等级加速
 * pocket-tetris-drop-*
 */
const PREFIX = 'pocket-tetris-drop-'
const KEYS = { best: PREFIX + 'best' }
const COLS = 10
const ROWS = 20
const TYPES = ['i', 'o', 't', 's', 'z', 'j', 'l']
const SHAPES = {
  i: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  o: [
    [1, 1],
    [1, 1],
  ],
  t: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  s: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  j: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  l: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
}
const LINE_SCORE = [0, 100, 300, 500, 800]
const KICKS = [
  [0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [0, 1], [-1, -1], [1, -1],
]

function byId(id) { return document.getElementById(id) }

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false
  el.textContent = msg
  el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2200)
}

function loadBest() {
  try { return Number(localStorage.getItem(KEYS.best)) || 0 }
  catch { showToast('本地数据读取失败'); return 0 }
}
function saveBest(n) {
  try { localStorage.setItem(KEYS.best, String(n)); return true }
  catch { showToast('本地保存失败'); return false }
}

function installViewport() {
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

function rotateMat(m) {
  const n = m.length
  const out = Array.from({ length: n }, () => Array(n).fill(0))
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[x][n - 1 - y] = m[y][x]
  return out
}
function shapeAt(type, rot) {
  let m = SHAPES[type].map((row) => row.slice())
  for (let i = 0; i < rot; i++) m = rotateMat(m)
  return m
}
function cellsOf(type, rot, x, y) {
  const m = shapeAt(type, rot)
  const out = []
  for (let r = 0; r < m.length; r++) {
    for (let c = 0; c < m[r].length; c++) {
      if (m[r][c]) out.push({ x: x + c, y: y + r })
    }
  }
  return out
}

function shuffleBag() {
  const bag = TYPES.slice()
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = bag[i]; bag[i] = bag[j]; bag[j] = t
  }
  return bag
}

function emptyGrid() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(''))
}

function gravityMs(level) {
  return Math.max(120, Math.round(800 * Math.pow(0.85, level - 1)))
}

let grid = emptyGrid()
let bag = []
let nextBag = []
let current = null
let nextType = ''
let score = 0
let best = loadBest()
let lines = 0
let level = 1
let over = false
let paused = false
let tickId = 0
let holdDrop = false

function takeFromBags() {
  if (!bag.length) {
    bag = nextBag.length ? nextBag : shuffleBag()
    nextBag = shuffleBag()
  }
  const type = bag.shift()
  if (!bag.length && !nextBag.length) nextBag = shuffleBag()
  if (!nextBag.length) nextBag = shuffleBag()
  nextType = bag.length ? bag[0] : nextBag[0]
  return type
}

function spawnX(type) {
  const w = SHAPES[type][0].length
  return Math.floor((COLS - w) / 2)
}

function fits(type, rot, x, y) {
  return cellsOf(type, rot, x, y).every((c) => {
    if (c.x < 0 || c.x >= COLS || c.y >= ROWS) return false
    if (c.y < 0) return true
    return !grid[c.y][c.x]
  })
}

function spawn() {
  const type = takeFromBags()
  const piece = { type, rot: 0, x: spawnX(type), y: 0 }
  if (!fits(piece.type, piece.rot, piece.x, piece.y)) {
    current = piece
    endGame()
    return false
  }
  current = piece
  return true
}

function ghostY() {
  if (!current) return 0
  let y = current.y
  while (fits(current.type, current.rot, current.x, y + 1)) y += 1
  return y
}

function lockPiece() {
  cellsOf(current.type, current.rot, current.x, current.y).forEach((c) => {
    if (c.y >= 0 && c.y < ROWS) grid[c.y][c.x] = current.type
  })
  let cleared = 0
  for (let y = ROWS - 1; y >= 0; y--) {
    if (grid[y].every(Boolean)) {
      grid.splice(y, 1)
      grid.unshift(Array(COLS).fill(''))
      cleared += 1
      y += 1
    }
  }
  if (cleared) {
    score += LINE_SCORE[cleared] * level
    lines += cleared
    const nextLevel = Math.floor(lines / 10) + 1
    if (nextLevel !== level) {
      level = nextLevel
      restartTick()
      showToast('加速 · 第 ' + level + ' 层')
    } else {
      showToast(cleared === 4 ? '一次消四行' : '消了 ' + cleared + ' 行')
    }
  }
  if (score > best) { best = score; saveBest(best) }
  spawn()
}

function shift(dx, dy, awardSoft) {
  if (!current || over || paused) return false
  const nx = current.x + dx
  const ny = current.y + dy
  if (!fits(current.type, current.rot, nx, ny)) return false
  current.x = nx
  current.y = ny
  if (awardSoft && dy > 0) score += dy
  render()
  return true
}

function move(dx, dy) {
  return shift(dx, dy, false)
}

function rotate() {
  if (!current || over || paused) return
  const rot = (current.rot + 1) % 4
  for (let k = 0; k < KICKS.length; k++) {
    const nx = current.x + KICKS[k][0]
    const ny = current.y + KICKS[k][1]
    if (fits(current.type, rot, nx, ny)) {
      current.rot = rot
      current.x = nx
      current.y = ny
      render()
      return
    }
  }
}

function softDrop() {
  if (!shift(0, 1, true)) lockPiece()
  render()
}

function paintMini(host, type) {
  host.textContent = ''
  const m = type ? shapeAt(type, 0) : []
  const dim = 4
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      const cell = document.createElement('div')
      const on = m[y] && m[y][x]
      cell.className = 'cell' + (on ? ' ' + type : '')
      host.appendChild(cell)
    }
  }
}

function render() {
  const well = byId('well')
  well.textContent = ''
  const occ = emptyGrid()
  const ghost = emptyGrid()
  if (current && !over) {
    const gy = ghostY()
    cellsOf(current.type, current.rot, current.x, gy).forEach((c) => {
      if (c.y >= 0 && c.y < ROWS) ghost[c.y][c.x] = current.type
    })
    cellsOf(current.type, current.rot, current.x, current.y).forEach((c) => {
      if (c.y >= 0 && c.y < ROWS) occ[c.y][c.x] = current.type
    })
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const cell = document.createElement('div')
      const locked = grid[y][x]
      const live = occ[y][x]
      const g = ghost[y][x]
      cell.className = 'cell'
      if (live) cell.classList.add(live)
      else if (locked) cell.classList.add(locked)
      else if (g) { cell.classList.add(g); cell.classList.add('ghost') }
      well.appendChild(cell)
    }
  }
  paintMini(byId('next'), nextType)
  byId('score').textContent = String(score)
  byId('best').textContent = String(best)
  byId('level').textContent = String(level)
  byId('lines').textContent = String(lines)
  if (over) byId('status').textContent = '放不下了'
  else if (paused) byId('status').textContent = '已暂停'
  else byId('status').textContent = '左右移动 · 旋转 · 软降'
}

function restartTick() {
  if (tickId) clearInterval(tickId)
  tickId = 0
  if (over || paused) return
  tickId = setInterval(() => {
    if (holdDrop) softDrop()
    else if (!shift(0, 1, false)) { lockPiece(); render() }
  }, gravityMs(level))
}

function endGame() {
  over = true
  paused = false
  if (tickId) clearInterval(tickId)
  tickId = 0
  if (score > best) { best = score; saveBest(best) }
  byId('overlay-kicker').textContent = '本局结束'
  byId('overlay-title').textContent = '放不下了'
  byId('overlay-lead').textContent = '本局 ' + score + ' 分 · 消 ' + lines + ' 行 · 最高 ' + best
  byId('btn-overlay').textContent = '再来一局'
  byId('overlay').hidden = false
  byId('btn-pause').textContent = '暂停'
  render()
  showToast('本局结束 · ' + score)
}

function setPaused(on) {
  if (over) return
  paused = on
  byId('overlay-kicker').textContent = '暂停'
  byId('overlay-title').textContent = '已暂停'
  byId('overlay-lead').textContent = '井里的块还在，分数 ' + score + '。'
  byId('btn-overlay').textContent = '继续'
  byId('overlay').hidden = !on
  byId('btn-pause').textContent = on ? '继续' : '暂停'
  if (on) {
    if (tickId) clearInterval(tickId)
    tickId = 0
  } else restartTick()
  render()
}

function newGame(silent) {
  grid = emptyGrid()
  bag = shuffleBag()
  nextBag = shuffleBag()
  score = 0
  lines = 0
  level = 1
  over = false
  paused = false
  holdDrop = false
  byId('overlay').hidden = true
  byId('btn-pause').textContent = '暂停'
  spawn()
  restartTick()
  render()
  if (silent !== true) showToast('新局')
}

installViewport()
byId('btn-left').addEventListener('click', () => move(-1, 0))
byId('btn-right').addEventListener('click', () => move(1, 0))
byId('btn-rotate').addEventListener('click', rotate)
const softBtn = byId('btn-soft')
softBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault()
  holdDrop = true
  softDrop()
})
;['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => {
  softBtn.addEventListener(ev, () => { holdDrop = false })
})
byId('btn-pause').addEventListener('click', () => {
  if (over) { newGame(); return }
  setPaused(!paused)
})
byId('btn-new').addEventListener('click', newGame)
byId('btn-overlay').addEventListener('click', () => {
  if (over) newGame()
  else setPaused(false)
})

const well = byId('well')
let swipe = null
well.addEventListener('pointerdown', (e) => {
  swipe = { x: e.clientX, y: e.clientY, used: false }
  well.setPointerCapture(e.pointerId)
})
well.addEventListener('pointermove', (e) => {
  if (!swipe || over || paused) return
  const dx = e.clientX - swipe.x
  const dy = e.clientY - swipe.y
  if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return
  if (Math.abs(dx) > Math.abs(dy)) {
    move(dx > 0 ? 1 : -1, 0)
    swipe.x = e.clientX
    swipe.used = true
  } else if (dy > 0) {
    softDrop()
    swipe.y = e.clientY
    swipe.used = true
  }
})
well.addEventListener('pointerup', (e) => {
  if (!swipe) return
  const dx = e.clientX - swipe.x
  const dy = e.clientY - swipe.y
  if (!swipe.used && dy < -24 && Math.abs(dy) > Math.abs(dx)) rotate()
  swipe = null
})

window.addEventListener('keydown', (e) => {
  const map = {
    ArrowLeft: () => move(-1, 0),
    ArrowRight: () => move(1, 0),
    ArrowDown: () => softDrop(),
    ArrowUp: () => rotate(),
    p: () => setPaused(!paused),
    P: () => setPaused(!paused),
  }
  if (!map[e.key]) return
  e.preventDefault()
  map[e.key]()
})

newGame(true)
