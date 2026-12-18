/**
 * 五子棋同机 — 15×15 · 人机 / 双人 · pocket-gomoku-local-*
 */
const PREFIX = 'pocket-gomoku-local-'
const KEYS = { stats: PREFIX + 'stats' }
const N = 15
const EMPTY = 0
const BLACK = 1
const WHITE = 2

function byId(id) { return document.getElementById(id) }

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2200)
}

function loadStats() {
  try {
    const raw = localStorage.getItem(KEYS.stats)
    const o = raw ? JSON.parse(raw) : null
    if (!o || typeof o !== 'object') return { win: 0, lose: 0, draw: 0 }
    return {
      win: Number(o.win) || 0,
      lose: Number(o.lose) || 0,
      draw: Number(o.draw) || 0,
    }
  } catch {
    showToast('本地数据读取失败')
    return { win: 0, lose: 0, draw: 0 }
  }
}
function saveStats(s) {
  try { localStorage.setItem(KEYS.stats, JSON.stringify(s)); return true }
  catch { showToast('本地保存失败'); return false }
}

function installKeyboardAssist() {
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

installKeyboardAssist()

let stats = loadStats()
let mode = 'ai' // ai | hotseat
/** @type {number[][]} */
let board = []
/** @type {{ x: number, y: number, p: number }[]} */
let history = []
let turn = BLACK
let over = false
let winner = EMPTY
let aiBusy = false

const canvas = byId('board')
const ctx = canvas.getContext('2d')

function setView(name) {
  byId('view-menu').hidden = name !== 'menu'
  byId('view-play').hidden = name !== 'play'
  byId('app').dataset.view = name
}

function renderStats() {
  byId('stat-win').textContent = String(stats.win)
  byId('stat-lose').textContent = String(stats.lose)
  byId('stat-draw').textContent = String(stats.draw)
}

function syncModeChips() {
  document.querySelectorAll('#mode-row .chip').forEach((b) => {
    b.classList.toggle('is-on', b.getAttribute('data-mode') === mode)
  })
}

function freshBoard() {
  board = Array.from({ length: N }, () => Array(N).fill(EMPTY))
  history = []
  turn = BLACK
  over = false
  winner = EMPTY
  aiBusy = false
}

function cellGeom() {
  const pad = 18
  const size = canvas.width
  const gap = (size - pad * 2) / (N - 1)
  return { pad, gap, size }
}

function draw() {
  const { pad, gap, size } = cellGeom()
  ctx.clearRect(0, 0, size, size)
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-board').trim() || '#d8c39a'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-board-line').trim() || '#333'
  ctx.lineWidth = 1.2
  for (let i = 0; i < N; i++) {
    const p = pad + i * gap
    ctx.beginPath(); ctx.moveTo(pad, p); ctx.lineTo(size - pad, p); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(p, pad); ctx.lineTo(p, size - pad); ctx.stroke()
  }
  // star points
  ;[[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]].forEach(([x, y]) => {
    ctx.beginPath()
    ctx.fillStyle = ctx.strokeStyle
    ctx.arc(pad + x * gap, pad + y * gap, 2.6, 0, Math.PI * 2)
    ctx.fill()
  })
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const p = board[y][x]
      if (!p) continue
      const cx = pad + x * gap
      const cy = pad + y * gap
      const r = gap * 0.42
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.2, cx, cy, r)
      if (p === BLACK) {
        g.addColorStop(0, '#555'); g.addColorStop(1, '#111')
      } else {
        g.addColorStop(0, '#fff'); g.addColorStop(1, '#ddd')
      }
      ctx.beginPath(); ctx.fillStyle = g; ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = p === BLACK ? '#000' : '#bbb'
      ctx.stroke()
    }
  }
  if (history.length) {
    const last = history[history.length - 1]
    const cx = pad + last.x * gap
    const cy = pad + last.y * gap
    ctx.beginPath()
    ctx.strokeStyle = '#c45'
    ctx.lineWidth = 2
    ctx.arc(cx, cy, gap * 0.18, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function hitCell(clientX, clientY) {
  const rect = canvas.getBoundingClientRect()
  const scale = canvas.width / rect.width
  const x = (clientX - rect.left) * scale
  const y = (clientY - rect.top) * scale
  const { pad, gap } = cellGeom()
  const gx = Math.round((x - pad) / gap)
  const gy = Math.round((y - pad) / gap)
  if (gx < 0 || gy < 0 || gx >= N || gy >= N) return null
  return { x: gx, y: gy }
}

function countDir(x, y, dx, dy, p) {
  let n = 0
  let cx = x + dx
  let cy = y + dy
  while (cx >= 0 && cy >= 0 && cx < N && cy < N && board[cy][cx] === p) {
    n += 1
    cx += dx
    cy += dy
  }
  return n
}

function isWin(x, y, p) {
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]]
  return dirs.some(([dx, dy]) => 1 + countDir(x, y, dx, dy, p) + countDir(x, y, -dx, -dy, p) >= 5)
}

function boardFull() {
  return board.every((row) => row.every((c) => c !== EMPTY))
}

function updateTurnUi() {
  if (over) {
    if (winner === EMPTY) byId('turn-label').textContent = '平局'
    else byId('turn-label').textContent = (winner === BLACK ? '黑方' : '白方') + '胜'
    byId('status').textContent = '本局结束 · 可再来或回菜单'
  } else {
    byId('turn-label').textContent = (turn === BLACK ? '黑方' : '白方') + '行棋'
    byId('status').textContent = mode === 'ai' && turn === WHITE ? '电脑思考中…' : '点空位落子'
  }
  byId('turn-mode').textContent = mode === 'ai' ? '人机' : '双人同机'
}

function finish(result) {
  over = true
  if (result === 'win') { winner = BLACK; stats.win += 1 }
  else if (result === 'lose') { winner = WHITE; stats.lose += 1 }
  else if (result === 'draw') { winner = EMPTY; stats.draw += 1 }
  else if (result === 'black') { winner = BLACK; if (mode === 'ai') stats.win += 1 }
  else if (result === 'white') { winner = WHITE; if (mode === 'ai') stats.lose += 1 }
  saveStats(stats)
  renderStats()
  updateTurnUi()
  showToast(winner === EMPTY ? '平局' : (winner === BLACK ? '黑方胜' : '白方胜'))
}

function place(x, y, p) {
  board[y][x] = p
  history.push({ x, y, p })
  draw()
  if (isWin(x, y, p)) {
    if (mode === 'ai') finish(p === BLACK ? 'win' : 'lose')
    else finish(p === BLACK ? 'black' : 'white')
    return true
  }
  if (boardFull()) { finish('draw'); return true }
  turn = p === BLACK ? WHITE : BLACK
  updateTurnUi()
  return false
}

function scoreCell(x, y, p) {
  if (board[y][x] !== EMPTY) return -1
  // temp place
  board[y][x] = p
  let best = 0
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]]
  dirs.forEach(([dx, dy]) => {
    const n = 1 + countDir(x, y, dx, dy, p) + countDir(x, y, -dx, -dy, p)
    best = Math.max(best, n)
  })
  board[y][x] = EMPTY
  return best
}

function aiMove() {
  if (over || turn !== WHITE || mode !== 'ai') return
  aiBusy = true
  updateTurnUi()
  window.setTimeout(() => {
    let best = null
    let bestScore = -1
    // prefer center bias
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (board[y][x] !== EMPTY) continue
        const attack = scoreCell(x, y, WHITE)
        const defend = scoreCell(x, y, BLACK)
        let s = attack * 10 + defend * 9
        if (attack >= 5) s += 1000
        if (defend >= 5) s += 800
        const dist = Math.abs(x - 7) + Math.abs(y - 7)
        s += Math.max(0, 8 - dist)
        if (s > bestScore) { bestScore = s; best = { x, y } }
      }
    }
    aiBusy = false
    if (!best) { finish('draw'); return }
    place(best.x, best.y, WHITE)
  }, 220)
}

function startGame() {
  freshBoard()
  setView('play')
  draw()
  updateTurnUi()
  showToast(mode === 'ai' ? '你执黑先行' : '黑方先行')
}

byId('mode-row').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip')
  if (!btn) return
  mode = btn.getAttribute('data-mode') || 'ai'
  syncModeChips()
})
byId('btn-start').addEventListener('click', startGame)
byId('btn-menu').addEventListener('click', () => { setView('menu'); renderStats() })
byId('btn-restart').addEventListener('click', startGame)
byId('btn-undo').addEventListener('click', () => {
  if (over) { showToast('本局已结束'); return }
  if (!history.length) { showToast('没有可悔的棋'); return }
  const steps = mode === 'ai' ? 2 : 1
  for (let i = 0; i < steps; i++) {
    const last = history.pop()
    if (!last) break
    board[last.y][last.x] = EMPTY
  }
  turn = history.length % 2 === 0 ? BLACK : WHITE
  draw(); updateTurnUi(); showToast('已悔棋')
})

canvas.addEventListener('pointerdown', (e) => {
  if (over || aiBusy) return
  if (mode === 'ai' && turn !== BLACK) return
  const cell = hitCell(e.clientX, e.clientY)
  if (!cell) return
  if (board[cell.y][cell.x] !== EMPTY) { showToast('此处已有子'); return }
  const ended = place(cell.x, cell.y, turn === BLACK ? BLACK : WHITE)
  // place already flipped turn; if AI mode and not ended, AI plays
  if (!ended && mode === 'ai' && turn === WHITE) aiMove()
})

// Fix place(): it receives p but uses turn flip incorrectly when called with explicit p
// Re-read place - it uses p for win check and sets turn to opposite of p. Good.
// But in pointerdown I pass turn===BLACK?BLACK:WHITE which is correct before place flips.

syncModeChips()
renderStats()
setView('menu')
