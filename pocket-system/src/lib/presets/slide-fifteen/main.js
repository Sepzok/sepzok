/**
 * 移格十五 — Oakgrain · pocket-slide-fifteen-*
 */
const PREFIX = 'pocket-slide-fifteen-'
const KEYS = { best: PREFIX + 'best' }
const N = 4
const SIZE = N * N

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
  try {
    const raw = localStorage.getItem(KEYS.best)
    const o = raw ? JSON.parse(raw) : null
    if (!o || typeof o !== 'object') return null
    const moves = Number(o.moves)
    const time = Number(o.time)
    if (!moves || !time) return null
    return { moves, time }
  } catch {
    showToast('本地数据读取失败')
    return null
  }
}
function saveBest(rec) {
  try { localStorage.setItem(KEYS.best, JSON.stringify(rec)); return true }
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

function fmtTime(ms) {
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  return m + ':' + String(s % 60).padStart(2, '0')
}

installViewport()

/** @type {number[]} */
let tiles = []
let empty = SIZE - 1
let moves = 0
let started = false
let over = false
let startAt = 0
let elapsed = 0
let tick = null
let best = loadBest()

function stopTick() {
  if (tick) { clearInterval(tick); tick = null }
}

function ensureTick() {
  if (started || over) return
  started = true
  startAt = Date.now()
  tick = setInterval(() => {
    elapsed = Date.now() - startAt
    byId('timer').textContent = fmtTime(elapsed)
  }, 200)
}

function isSolved() {
  for (let i = 0; i < SIZE - 1; i++) if (tiles[i] !== i + 1) return false
  return tiles[SIZE - 1] === 0
}

function xy(i) { return { x: i % N, y: Math.floor(i / N) } }

function adjacent(a, b) {
  const pa = xy(a)
  const pb = xy(b)
  return Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y) === 1
}

function legalFromEmpty() {
  const { x, y } = xy(empty)
  const out = []
  ;[[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
    const nx = x + dx
    const ny = y + dy
    if (nx >= 0 && ny >= 0 && nx < N && ny < N) out.push(ny * N + nx)
  })
  return out
}

function slideIndex(i) {
  if (over || !adjacent(i, empty)) return false
  tiles[empty] = tiles[i]
  tiles[i] = 0
  empty = i
  return true
}

function shuffleBoard() {
  tiles = Array.from({ length: SIZE }, (_, i) => (i === SIZE - 1 ? 0 : i + 1))
  empty = SIZE - 1
  let last = -1
  const steps = 80 + Math.floor(Math.random() * 60)
  for (let s = 0; s < steps; s++) {
    const opts = legalFromEmpty().filter((i) => i !== last)
    const pick = opts[Math.floor(Math.random() * opts.length)]
    last = empty
    slideIndex(pick)
  }
  if (isSolved()) {
    const opts = legalFromEmpty()
    slideIndex(opts[0])
  }
}

function maybeWin() {
  if (!isSolved()) return
  over = true
  stopTick()
  elapsed = started ? Date.now() - startAt : elapsed
  const rec = { moves, time: elapsed }
  if (!best || moves < best.moves || (moves === best.moves && elapsed < best.time)) {
    best = rec
    saveBest(best)
  }
  byId('status').textContent = '还原完成'
  showToast('完成 · ' + moves + ' 步 · ' + fmtTime(elapsed))
  render()
}

function play(i) {
  if (over) return
  if (!adjacent(i, empty)) return
  ensureTick()
  slideIndex(i)
  moves += 1
  render()
  maybeWin()
}

function render() {
  const board = byId('board')
  board.textContent = ''
  const ready = new Set(legalFromEmpty())
  tiles.forEach((v, i) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'tile' + (v === 0 ? ' is-empty' : (ready.has(i) ? ' is-ready' : ''))
    btn.setAttribute('role', 'gridcell')
    btn.textContent = v ? String(v) : ''
    btn.setAttribute('aria-label', v ? String(v) : '空位')
    if (v && !over) btn.addEventListener('click', () => play(i))
    if (over || !v) btn.disabled = true
    board.appendChild(btn)
  })
  byId('moves').textContent = String(moves)
  byId('timer').textContent = fmtTime(elapsed)
  byId('best').textContent = best ? (best.moves + '步') : '—'
}

function fresh() {
  shuffleBoard()
  moves = 0
  started = false
  over = false
  elapsed = 0
  stopTick()
  byId('status').textContent = '点空位旁的木块滑动'
  render()
}

byId('btn-new').addEventListener('click', () => { fresh(); showToast('已重洗') })

window.addEventListener('keydown', (e) => {
  if (over) return
  const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N }
  if (map[e.key] == null) return
  e.preventDefault()
  const from = empty + map[e.key]
  if (from < 0 || from >= SIZE) return
  if (!adjacent(from, empty)) return
  play(from)
})

fresh()
