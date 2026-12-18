/**
 * 黑白棋 — Paulownia · pocket-reversi-local-*
 */
const PREFIX = 'pocket-reversi-local-'
const KEYS = { stats: PREFIX + 'stats' }
const N = 8
const DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]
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
    return { win: Number(o && o.win) || 0, lose: Number(o && o.lose) || 0 }
  } catch { return { win: 0, lose: 0 } }
}
function saveStats(s) {
  try { localStorage.setItem(KEYS.stats, JSON.stringify(s)); return true }
  catch { showToast('本地保存失败'); return false }
}

function emptyBoard() {
  const g = Array.from({ length: N }, () => Array(N).fill(0))
  g[3][3] = 2; g[3][4] = 1; g[4][3] = 1; g[4][4] = 2
  return g
}
function inb(x, y) { return x >= 0 && y >= 0 && x < N && y < N }
function flipsAt(g, x, y, color) {
  if (g[y][x]) return []
  const out = []
  DIRS.forEach(([dx, dy]) => {
    const line = []
    let cx = x + dx, cy = y + dy
    while (inb(cx, cy) && g[cy][cx] && g[cy][cx] !== color) {
      line.push([cx, cy]); cx += dx; cy += dy
    }
    if (line.length && inb(cx, cy) && g[cy][cx] === color) out.push(...line)
  })
  return out
}
function moves(g, color) {
  const list = []
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const f = flipsAt(g, x, y, color)
    if (f.length) list.push({ x, y, flips: f })
  }
  return list
}
function apply(g, x, y, color, flips) {
  const n = g.map((r) => r.slice())
  n[y][x] = color
  flips.forEach(([fx, fy]) => { n[fy][fx] = color })
  return n
}
function count(g) {
  let b = 0, w = 0
  g.forEach((r) => r.forEach((v) => { if (v === 1) b++; else if (v === 2) w++ }))
  return { b, w }
}

let grid = emptyBoard()
let turn = 1
let mode = 'ai'
let over = false
let stats = loadStats()

function render() {
  const c = count(grid)
  byId('black').textContent = String(c.b)
  byId('white').textContent = String(c.w)
  byId('record').textContent = '胜 ' + stats.win + ' · 负 ' + stats.lose
  const legal = over ? [] : moves(grid, turn)
  const board = byId('board')
  board.textContent = ''
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cell = document.createElement('button')
    cell.type = 'button'
    cell.className = 'cell'
    cell.setAttribute('role', 'gridcell')
    const mv = legal.find((m) => m.x === x && m.y === y)
    if (mv) cell.classList.add('legal')
    if (grid[y][x]) {
      const d = document.createElement('span')
      d.className = 'disc ' + (grid[y][x] === 1 ? 'b' : 'w')
      cell.appendChild(d)
    }
    cell.addEventListener('click', () => play(x, y))
    board.appendChild(cell)
  }
}

function finishIfNeeded() {
  const m1 = moves(grid, 1)
  const m2 = moves(grid, 2)
  if (m1.length || m2.length) {
    if (!moves(grid, turn).length) {
      turn = 3 - turn
      byId('status').textContent = (turn === 1 ? '黑' : '白') + '无子可下，换手'
      if (mode === 'ai' && turn === 2) window.setTimeout(aiMove, 280)
    }
    return
  }
  over = true
  const c = count(grid)
  if (c.b > c.w) { stats.win += 1; byId('status').textContent = '黑胜 · ' + c.b + ':' + c.w; showToast('黑胜') }
  else if (c.w > c.b) { stats.lose += 1; byId('status').textContent = '白胜 · ' + c.b + ':' + c.w; showToast('白胜') }
  else { byId('status').textContent = '和棋'; showToast('和棋') }
  saveStats(stats)
}

function play(x, y) {
  if (over) return
  if (mode === 'ai' && turn === 2) return
  const mv = moves(grid, turn).find((m) => m.x === x && m.y === y)
  if (!mv) { showToast('这里不能下'); return }
  grid = apply(grid, x, y, turn, mv.flips)
  turn = 3 - turn
  byId('status').textContent = (turn === 1 ? '黑' : '白') + '走'
  render()
  finishIfNeeded()
  if (!over && mode === 'ai' && turn === 2) window.setTimeout(aiMove, 320)
}

function aiMove() {
  if (over || turn !== 2) return
  const list = moves(grid, 2)
  if (!list.length) { finishIfNeeded(); render(); return }
  list.sort((a, b) => b.flips.length - a.flips.length)
  const pick = list[0]
  grid = apply(grid, pick.x, pick.y, 2, pick.flips)
  turn = 1
  byId('status').textContent = '黑走'
  render()
  finishIfNeeded()
  render()
}

function fresh() {
  grid = emptyBoard()
  turn = 1
  over = false
  byId('status').textContent = '黑棋先走 · 点合法格'
  render()
}

document.querySelectorAll('#mode-row .chip').forEach((b) => {
  b.addEventListener('click', () => {
    mode = b.getAttribute('data-mode')
    document.querySelectorAll('#mode-row .chip').forEach((x) => x.classList.toggle('is-on', x === b))
    fresh(); showToast(mode === 'ai' ? '对人机' : '双人同机')
  })
})
byId('btn-new').addEventListener('click', () => { fresh(); showToast('新局') })
fresh()
