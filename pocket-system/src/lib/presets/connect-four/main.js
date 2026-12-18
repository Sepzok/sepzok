/**
 * 四子棋 — Playground · pocket-connect-four-*
 */
const PREFIX = 'pocket-connect-four-'
const KEYS = { stats: PREFIX + 'stats' }
const COLS = 7
const ROWS = 6
const EMPTY = 0
const CORAL = 1
const TEAL = 2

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

function loadStats() {
  try {
    const raw = localStorage.getItem(KEYS.stats)
    const o = raw ? JSON.parse(raw) : null
    if (!o || typeof o !== 'object') return { coral: 0, teal: 0 }
    return { coral: Number(o.coral) || 0, teal: Number(o.teal) || 0 }
  } catch {
    showToast('本地数据读取失败')
    return { coral: 0, teal: 0 }
  }
}
function saveStats(s) {
  try { localStorage.setItem(KEYS.stats, JSON.stringify(s)); return true }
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

installViewport()

let stats = loadStats()
let mode = 'ai'
/** @type {number[][]} */
let board = []
let turn = CORAL
let over = false
let winner = EMPTY
/** @type {{ r: number, c: number }[]} */
let winLine = []
let aiBusy = false

function setView(name) {
  byId('view-menu').hidden = name !== 'menu'
  byId('view-play').hidden = name !== 'play'
  byId('app').dataset.view = name
}

function renderStats() {
  byId('stat-coral').textContent = String(stats.coral)
  byId('stat-teal').textContent = String(stats.teal)
}

function syncModeChips() {
  document.querySelectorAll('#mode-row .chip').forEach((b) => {
    b.classList.toggle('is-on', b.getAttribute('data-mode') === mode)
  })
}

function freshBoard() {
  board = Array.from({ length: ROWS }, () => Array(COLS).fill(EMPTY))
  turn = CORAL
  over = false
  winner = EMPTY
  winLine = []
  aiBusy = false
}

function dropRow(col) {
  for (let r = ROWS - 1; r >= 0; r--) if (board[r][col] === EMPTY) return r
  return -1
}

function countDir(r, c, dr, dc, p) {
  let n = 0
  let rr = r + dr
  let cc = c + dc
  while (rr >= 0 && cc >= 0 && rr < ROWS && cc < COLS && board[rr][cc] === p) {
    n += 1
    rr += dr
    cc += dc
  }
  return n
}

function lineFrom(r, c, p) {
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]]
  for (const [dr, dc] of dirs) {
    const a = countDir(r, c, dr, dc, p)
    const b = countDir(r, c, -dr, -dc, p)
    if (1 + a + b >= 4) {
      const cells = [{ r, c }]
      for (let i = 1; i <= a; i++) cells.push({ r: r + dr * i, c: c + dc * i })
      for (let i = 1; i <= b; i++) cells.push({ r: r - dr * i, c: c - dc * i })
      return cells.slice(0, 4)
    }
  }
  return null
}

function boardFull() {
  return board[0].every((v) => v !== EMPTY)
}

function nameOf(p) { return p === CORAL ? '珊瑚' : '青绿' }

function updateTurnUi() {
  if (over) {
    byId('turn-label').textContent = winner ? (nameOf(winner) + '胜') : '平局'
    byId('status').textContent = '本局结束 · 可再来或回菜单'
  } else {
    byId('turn-label').textContent = nameOf(turn) + '行棋'
    byId('status').textContent = mode === 'ai' && turn === TEAL ? '电脑落子…' : '点一列落下棋子'
  }
  byId('turn-mode').textContent = mode === 'ai' ? '人机' : '双人同机'
}

function finish(p) {
  over = true
  winner = p
  if (p === CORAL) stats.coral += 1
  else if (p === TEAL) stats.teal += 1
  saveStats(stats)
  renderStats()
  updateTurnUi()
  showToast(p ? (nameOf(p) + '连四') : '平局')
}

function place(col, p) {
  const r = dropRow(col)
  if (r < 0) return false
  board[r][col] = p
  const line = lineFrom(r, col, p)
  if (line) {
    winLine = line
    finish(p)
    render()
    return true
  }
  if (boardFull()) {
    finish(EMPTY)
    render()
    return true
  }
  turn = p === CORAL ? TEAL : CORAL
  render()
  updateTurnUi()
  return false
}

function wouldWin(col, p) {
  const r = dropRow(col)
  if (r < 0) return false
  board[r][col] = p
  const ok = !!lineFrom(r, col, p)
  board[r][col] = EMPTY
  return ok
}

function aiPick() {
  const legal = []
  for (let c = 0; c < COLS; c++) if (dropRow(c) >= 0) legal.push(c)
  if (!legal.length) return -1
  for (const c of legal) if (wouldWin(c, TEAL)) return c
  for (const c of legal) if (wouldWin(c, CORAL)) return c
  const order = [3, 2, 4, 1, 5, 0, 6].filter((c) => legal.includes(c))
  if (Math.random() < 0.18 && order.length > 1) return order[1]
  return order[0]
}

function aiMove() {
  if (over || mode !== 'ai' || turn !== TEAL) return
  aiBusy = true
  updateTurnUi()
  window.setTimeout(() => {
    aiBusy = false
    const col = aiPick()
    if (col < 0) { finish(EMPTY); render(); return }
    place(col, TEAL)
  }, 260)
}

function tryDrop(col) {
  if (over || aiBusy) return
  if (mode === 'ai' && turn !== CORAL) return
  if (dropRow(col) < 0) { showToast('这一列满了'); return }
  const ended = place(col, turn)
  if (!ended && mode === 'ai' && turn === TEAL) aiMove()
}

function render() {
  const boardEl = byId('board')
  boardEl.textContent = ''
  const winSet = new Set(winLine.map((c) => c.r + ',' + c.c))
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'slot' + (winSet.has(r + ',' + c) ? ' is-win' : '')
      btn.setAttribute('role', 'gridcell')
      btn.setAttribute('aria-label', (c + 1) + '列')
      const v = board[r][c]
      if (v) {
        const disc = document.createElement('span')
        disc.className = 'disc ' + (v === CORAL ? 'coral' : 'teal')
        btn.appendChild(disc)
      }
      btn.addEventListener('click', () => tryDrop(c))
      boardEl.appendChild(btn)
    }
  }
  const rack = byId('rack')
  rack.textContent = ''
  for (let c = 0; c < COLS; c++) {
    const d = document.createElement('span')
    d.className = 'rack-dot'
    if (!over) d.classList.add(turn === CORAL ? 'is-coral' : 'is-teal')
    rack.appendChild(d)
  }
}

function startGame() {
  freshBoard()
  setView('play')
  render()
  updateTurnUi()
  showToast(mode === 'ai' ? '你执珊瑚先手' : '珊瑚先手')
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

syncModeChips()
renderStats()
setView('menu')
