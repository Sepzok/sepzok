/**
 * 三消果 — Orchard · pocket-match-three-*
 */
const PREFIX = 'pocket-match-three-'
const KEYS = { best: PREFIX + 'best' }
const N = 8
const FRUITS = [
  { id: 0, label: '桃', cls: 'peach' },
  { id: 1, label: '杏', cls: 'apricot' },
  { id: 2, label: '梨', cls: 'pear' },
  { id: 3, label: '葡', cls: 'grape' },
  { id: 4, label: '柠', cls: 'lemon' },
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

installViewport()

/** @type {number[][]} */
let grid = []
let score = 0
let level = 1
let best = loadBest()
let busy = false
/** @type {{ x: number, y: number } | null} */
let pick = null

function randType() {
  return Math.floor(Math.random() * FRUITS.length)
}

function wouldMatch(g, x, y, t) {
  if (x >= 2 && g[y][x - 1] === t && g[y][x - 2] === t) return true
  if (y >= 2 && g[y - 1][x] === t && g[y - 2][x] === t) return true
  return false
}

function fillSafe(g, x, y) {
  let guard = 0
  let t = randType()
  while (wouldMatch(g, x, y, t) && guard < 12) {
    t = (t + 1) % FRUITS.length
    guard += 1
  }
  return t
}

function freshGrid() {
  const g = Array.from({ length: N }, () => Array(N).fill(0))
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) g[y][x] = fillSafe(g, x, y)
  return g
}

function markMatches(g) {
  const mark = Array.from({ length: N }, () => Array(N).fill(false))
  for (let y = 0; y < N; y++) {
    let run = 1
    for (let x = 1; x <= N; x++) {
      if (x < N && g[y][x] === g[y][x - 1]) run += 1
      else {
        if (run >= 3) for (let k = 0; k < run; k++) mark[y][x - 1 - k] = true
        run = 1
      }
    }
  }
  for (let x = 0; x < N; x++) {
    let run = 1
    for (let y = 1; y <= N; y++) {
      if (y < N && g[y][x] === g[y - 1][x]) run += 1
      else {
        if (run >= 3) for (let k = 0; k < run; k++) mark[y - 1 - k][x] = true
        run = 1
      }
    }
  }
  return mark
}

function countMarks(mark) {
  let n = 0
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (mark[y][x]) n += 1
  return n
}

function gravityFill(g) {
  for (let x = 0; x < N; x++) {
    const kept = []
    for (let y = N - 1; y >= 0; y--) if (g[y][x] != null) kept.push(g[y][x])
    for (let y = N - 1; y >= 0; y--) {
      const idx = N - 1 - y
      g[y][x] = idx < kept.length ? kept[idx] : randType()
    }
  }
}

function adjacent(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
}

function swapCells(a, b) {
  const t = grid[a.y][a.x]
  grid[a.y][a.x] = grid[b.y][b.x]
  grid[b.y][b.x] = t
}

function applyScore(cleared, combo) {
  const gained = cleared * 10 * combo
  score += gained
  const nextLevel = Math.floor(score / 800) + 1
  if (nextLevel > level) {
    level = nextLevel
    showToast('第 ' + level + ' 关')
  }
  if (score > best) {
    best = score
    saveBest(best)
  }
  return gained
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function render(popSet) {
  const board = byId('board')
  board.textContent = ''
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = grid[y][x]
    const meta = FRUITS[t] || FRUITS[0]
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'fruit ' + meta.cls
    if (pick && pick.x === x && pick.y === y) btn.classList.add('is-on')
    if (popSet && popSet.has(y + ',' + x)) btn.classList.add('is-pop')
    btn.textContent = meta.label
    btn.setAttribute('role', 'gridcell')
    btn.setAttribute('aria-label', meta.label)
    btn.addEventListener('click', () => onCell(x, y))
    board.appendChild(btn)
  }
  byId('score').textContent = String(score)
  byId('level').textContent = String(level)
  byId('best').textContent = String(best)
}

async function resolveCascades() {
  let combo = 0
  let total = 0
  for (let guard = 0; guard < 24; guard++) {
    const mark = markMatches(grid)
    const n = countMarks(mark)
    if (!n) break
    combo += 1
    const pop = new Set()
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (mark[y][x]) pop.add(y + ',' + x)
    }
    render(pop)
    await wait(160)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (mark[y][x]) grid[y][x] = null
    }
    total += applyScore(n, combo)
    gravityFill(grid)
    render()
    await wait(80)
  }
  return { combo, total }
}

async function onCell(x, y) {
  if (busy) return
  const cell = { x, y }
  if (!pick) {
    pick = cell
    render()
    return
  }
  if (pick.x === x && pick.y === y) {
    pick = null
    render()
    return
  }
  if (!adjacent(pick, cell)) {
    pick = cell
    render()
    return
  }
  busy = true
  const a = pick
  pick = null
  swapCells(a, cell)
  const first = markMatches(grid)
  if (!countMarks(first)) {
    swapCells(a, cell)
    render()
    byId('status').textContent = '这样换不成三连'
    busy = false
    return
  }
  render()
  const { combo, total } = await resolveCascades()
  byId('status').textContent = combo > 1 ? ('连消 ×' + combo + '  +' + total) : ('+' + total)
  busy = false
}

function fresh() {
  grid = freshGrid()
  score = 0
  level = 1
  pick = null
  busy = false
  byId('status').textContent = '点两颗相邻果对换'
  render()
}

byId('btn-new').addEventListener('click', () => { fresh(); showToast('新田') })
fresh()
