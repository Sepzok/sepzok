import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";var t;function n(){return(n=e((()=>{t=`/**
 * 2048 — Sandstone · pocket-tile-2048-*
 */
const PREFIX = 'pocket-tile-2048-'
const KEYS = { best: PREFIX + 'best' }
const N = 4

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
  try { return Number(localStorage.getItem(KEYS.best)) || 0 } catch { return 0 }
}
function saveBest(n) {
  try { localStorage.setItem(KEYS.best, String(n)); return true } catch { showToast('本地保存失败'); return false }
}

/** @type {number[][]} */
let grid = []
let score = 0
let best = loadBest()
let over = false

function emptyCells() {
  const out = []
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!grid[y][x]) out.push({ x, y })
  return out
}

function spawn() {
  const cells = emptyCells()
  if (!cells.length) return
  const c = cells[Math.floor(Math.random() * cells.length)]
  grid[c.y][c.x] = Math.random() < 0.9 ? 2 : 4
}

function fresh() {
  grid = Array.from({ length: N }, () => Array(N).fill(0))
  score = 0
  over = false
  spawn(); spawn()
  render()
  byId('status').textContent = '滑动或用方向键'
}

function slideRow(row) {
  const nums = row.filter((v) => v)
  const out = []
  let gained = 0
  for (let i = 0; i < nums.length; i++) {
    if (nums[i] && nums[i] === nums[i + 1]) {
      const v = nums[i] * 2
      out.push(v)
      gained += v
      i++
    } else out.push(nums[i])
  }
  while (out.length < N) out.push(0)
  return { row: out, gained }
}

function rotate(g) {
  const n = Array.from({ length: N }, () => Array(N).fill(0))
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) n[x][N - 1 - y] = g[y][x]
  return n
}

function move(dir) {
  if (over) return
  let g = grid.map((r) => r.slice())
  // 0 left, 1 up, 2 right, 3 down via rotations
  for (let i = 0; i < dir; i++) g = rotate(g)
  let moved = false
  let gained = 0
  for (let y = 0; y < N; y++) {
    const before = g[y].slice()
    const res = slideRow(g[y])
    g[y] = res.row
    gained += res.gained
    if (before.some((v, i) => v !== res.row[i])) moved = true
  }
  for (let i = 0; i < (4 - dir) % 4; i++) g = rotate(g)
  if (!moved) return
  grid = g
  score += gained
  if (score > best) { best = score; saveBest(best) }
  spawn()
  render()
  if (!canMove()) {
    over = true
    byId('status').textContent = '没有可走步了'
    showToast('本局结束 · ' + score)
  } else if (gained) {
    byId('status').textContent = '+' + gained
  }
}

function canMove() {
  if (emptyCells().length) return true
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = grid[y][x]
    if (x + 1 < N && grid[y][x + 1] === v) return true
    if (y + 1 < N && grid[y + 1][x] === v) return true
  }
  return false
}

function render() {
  const board = byId('board')
  board.textContent = ''
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = grid[y][x]
    const cell = document.createElement('div')
    cell.className = 'cell' + (v ? ' v' + Math.min(v, 4096) : '')
    cell.setAttribute('role', 'gridcell')
    cell.textContent = v ? String(v) : ''
    board.appendChild(cell)
  }
  byId('score').textContent = String(score)
  byId('best').textContent = String(best)
}

let touchStart = null
byId('board').addEventListener('pointerdown', (e) => {
  touchStart = { x: e.clientX, y: e.clientY }
  byId('board').setPointerCapture(e.pointerId)
})
byId('board').addEventListener('pointerup', (e) => {
  if (!touchStart) return
  const dx = e.clientX - touchStart.x
  const dy = e.clientY - touchStart.y
  touchStart = null
  if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return
  if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 2 : 0)
  else move(dy > 0 ? 3 : 1)
})
window.addEventListener('keydown', (e) => {
  const map = { ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2, ArrowDown: 3 }
  if (map[e.key] == null) return
  e.preventDefault()
  move(map[e.key])
})
byId('btn-new').addEventListener('click', () => { fresh(); showToast('新局') })

fresh()
`})))()}n();export{t as default};