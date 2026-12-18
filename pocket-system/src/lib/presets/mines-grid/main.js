/**
 * 扫雷格 — Blueprint · pocket-mines-grid-*
 */
const PREFIX = 'pocket-mines-grid-'
const KEYS = { best: PREFIX + 'best' }
const DIFFS = {
  easy: { n: 9, mines: 10 },
  hard: { n: 16, mines: 40 },
}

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
    if (!o || typeof o !== 'object') return { easy: 0, hard: 0 }
    return { easy: Number(o.easy) || 0, hard: Number(o.hard) || 0 }
  } catch {
    showToast('本地数据读取失败')
    return { easy: 0, hard: 0 }
  }
}
function saveBest(best) {
  try { localStorage.setItem(KEYS.best, JSON.stringify(best)); return true }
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

let diff = 'easy'
let best = loadBest()
let n = 9
let mineCount = 10
/** @type {{ mine: boolean, open: boolean, flag: boolean, adj: number }[][]} */
let grid = []
let started = false
let over = false
let won = false
let flagMode = false
let startAt = 0
let elapsed = 0
let tick = null
let pressTimer = null
let pressFlagged = false

function minesLeft() {
  let flags = 0
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (grid[y][x].flag) flags += 1
  return mineCount - flags
}

function neighbors(x, y) {
  const out = []
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue
    const nx = x + dx
    const ny = y + dy
    if (nx >= 0 && ny >= 0 && nx < n && ny < n) out.push({ x: nx, y: ny })
  }
  return out
}

function emptyGrid() {
  grid = Array.from({ length: n }, () => Array.from({ length: n }, () => ({
    mine: false, open: false, flag: false, adj: 0,
  })))
}

function plantMines(safeX, safeY) {
  const forbidden = new Set()
  forbidden.add(safeY * n + safeX)
  neighbors(safeX, safeY).forEach((c) => forbidden.add(c.y * n + c.x))
  const spots = []
  for (let i = 0; i < n * n; i++) if (!forbidden.has(i)) spots.push(i)
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = spots[i]; spots[i] = spots[j]; spots[j] = t
  }
  const take = Math.min(mineCount, spots.length)
  for (let i = 0; i < take; i++) {
    const id = spots[i]
    grid[Math.floor(id / n)][id % n].mine = true
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (grid[y][x].mine) continue
    grid[y][x].adj = neighbors(x, y).filter((c) => grid[c.y][c.x].mine).length
  }
}

function stopTick() {
  if (tick) { clearInterval(tick); tick = null }
}

function startTick() {
  stopTick()
  startAt = Date.now()
  tick = setInterval(() => {
    elapsed = Date.now() - startAt
    byId('timer').textContent = fmtTime(elapsed)
  }, 200)
}

function syncHud() {
  byId('mines-left').textContent = String(Math.max(0, minesLeft()))
  byId('timer').textContent = fmtTime(elapsed)
  const b = best[diff]
  byId('best').textContent = b ? fmtTime(b) : '—'
}

function setStatus(text) {
  byId('status').textContent = text
}

function allSafeOpen() {
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!grid[y][x].mine && !grid[y][x].open) return false
  }
  return true
}

function finish(didWin) {
  over = true
  won = didWin
  stopTick()
  elapsed = started ? Date.now() - startAt : elapsed
  if (didWin) {
    if (!best[diff] || elapsed < best[diff]) {
      best[diff] = elapsed
      saveBest(best)
    }
    setStatus('图已清完')
    showToast('完成 · ' + fmtTime(elapsed))
  } else {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (grid[y][x].mine) grid[y][x].open = true
    }
    setStatus('踩到雷了')
    showToast('本局结束')
  }
  syncHud()
  render()
}

function reveal(x, y) {
  if (over) return
  const cell = grid[y][x]
  if (cell.open || cell.flag) return
  if (!started) {
    plantMines(x, y)
    started = true
    startTick()
  }
  if (cell.mine) {
    cell.open = true
    cell.boom = true
    finish(false)
    return
  }
  const stack = [{ x, y }]
  while (stack.length) {
    const cur = stack.pop()
    const c = grid[cur.y][cur.x]
    if (c.open || c.flag || c.mine) continue
    c.open = true
    if (c.adj === 0) {
      neighbors(cur.x, cur.y).forEach((nb) => {
        const ncell = grid[nb.y][nb.x]
        if (!ncell.open && !ncell.flag) stack.push(nb)
      })
    }
  }
  if (allSafeOpen()) finish(true)
  else { syncHud(); render() }
}

function toggleFlag(x, y) {
  if (over) return
  const cell = grid[y][x]
  if (cell.open) return
  cell.flag = !cell.flag
  syncHud()
  render()
}

function render() {
  const board = byId('board')
  board.dataset.n = String(n)
  board.textContent = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = grid[y][x]
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'cell'
    btn.setAttribute('role', 'gridcell')
    btn.setAttribute('aria-label', c.open ? (c.mine ? '雷' : (c.adj ? String(c.adj) : '空')) : (c.flag ? '旗' : '未开'))
    if (c.open) {
      btn.classList.add('is-open')
      if (c.mine) {
        btn.classList.add(c.boom ? 'is-boom' : 'is-mine')
        btn.textContent = '雷'
      } else if (c.adj) {
        btn.classList.add('n' + c.adj)
        btn.textContent = String(c.adj)
      }
    } else if (c.flag) {
      btn.classList.add('is-flag')
      btn.textContent = '旗'
      if (over && !c.mine) btn.classList.add('is-wrong')
    }
    if (over) btn.disabled = true
    bindCell(btn, x, y)
    board.appendChild(btn)
  }
}

function bindCell(btn, x, y) {
  const clearPress = () => {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = null }
  }
  let origin = null
  btn.addEventListener('pointerdown', (e) => {
    if (over) return
    pressFlagged = false
    origin = { x: e.clientX, y: e.clientY }
    clearPress()
    pressTimer = setTimeout(() => {
      toggleFlag(x, y)
      pressFlagged = true
    }, 480)
    if (btn.setPointerCapture) {
      try { btn.setPointerCapture(e.pointerId) } catch { /* ignore */ }
    }
  })
  btn.addEventListener('pointermove', (e) => {
    if (!origin) return
    const dx = e.clientX - origin.x
    const dy = e.clientY - origin.y
    if (dx * dx + dy * dy > 144) { clearPress(); origin = null }
  })
  btn.addEventListener('pointerup', () => {
    clearPress()
    origin = null
    if (pressFlagged || over) return
    if (flagMode) toggleFlag(x, y)
    else reveal(x, y)
  })
  btn.addEventListener('pointercancel', () => { clearPress(); origin = null })
}

function fresh() {
  const spec = DIFFS[diff]
  n = spec.n
  mineCount = spec.mines
  emptyGrid()
  started = false
  over = false
  won = false
  elapsed = 0
  stopTick()
  byId('board-scroll').scrollTop = 0
  byId('board-scroll').scrollLeft = 0
  setStatus(flagMode ? '插旗开 · 点格插旗' : '点格揭开 · 长按或开插旗')
  syncHud()
  render()
}

function syncDiffChips() {
  document.querySelectorAll('#diff-row .chip').forEach((b) => {
    b.classList.toggle('is-on', b.getAttribute('data-diff') === diff)
  })
}

function syncFlagBtn() {
  const btn = byId('btn-flag')
  btn.classList.toggle('is-on', flagMode)
  btn.setAttribute('aria-pressed', flagMode ? 'true' : 'false')
  btn.textContent = flagMode ? '插旗开' : '插旗关'
}

byId('diff-row').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip')
  if (!btn) return
  const next = btn.getAttribute('data-diff')
  if (!DIFFS[next] || next === diff) return
  diff = next
  syncDiffChips()
  fresh()
  showToast(diff === 'hard' ? '16×16 盘内滑动' : '9×9')
})
byId('btn-flag').addEventListener('click', () => {
  flagMode = !flagMode
  syncFlagBtn()
  setStatus(flagMode ? '插旗开 · 点格插旗' : '点格揭开 · 长按或开插旗')
})
byId('btn-new').addEventListener('click', () => { fresh(); showToast('新图') })
byId('board').addEventListener('contextmenu', (e) => e.preventDefault())

syncDiffChips()
syncFlagBtn()
fresh()
