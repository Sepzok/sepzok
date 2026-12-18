/**
 * 数独九宫 — Indigo Paper · pocket-sudoku-nine-*
 * 题库为手写有效盘，启动时用回溯核对唯一解。
 */
const PREFIX = 'pocket-sudoku-nine-'
const KEYS = { best: PREFIX + 'best' }

const BANK = [
  { id: 'e1', diff: 'easy', givens: '530070000600195000098000060800060003400803001700020006060000280000419005000080079' },
  { id: 'e2', diff: 'easy', givens: '003020600900305001001806400008102900700000008006708200002609500800203009005010300' },
  { id: 'e3', diff: 'easy', givens: '200080300060070084030500209000105408000000000402706000301007040720040060004010003' },
  { id: 'm1', diff: 'medium', givens: '030608012670000308008000000050001420000800001700020006060030200200019005045000000' },
  { id: 'm2', diff: 'medium', givens: '000000907000420180000705026100904000050000040000507009920108000034059000507000000' },
  { id: 'm3', diff: 'medium', givens: '000901607907045801001006400548000000020000100000090005300009510010000760000400000' },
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

function parse81(s) {
  return String(s).replace(/\D/g, '').padEnd(81, '0').slice(0, 81).split('').map((ch) => Number(ch) || 0)
}

function isValidAt(grid, i, n) {
  const r = Math.floor(i / 9)
  const c = i % 9
  for (let k = 0; k < 9; k++) {
    if (grid[r * 9 + k] === n) return false
    if (grid[k * 9 + c] === n) return false
    const br = Math.floor(r / 3) * 3 + Math.floor(k / 3)
    const bc = Math.floor(c / 3) * 3 + (k % 3)
    if (grid[br * 9 + bc] === n) return false
  }
  return true
}

function solveGrid(src) {
  const g = src.slice()
  function rec() {
    const i = g.indexOf(0)
    if (i < 0) return true
    for (let n = 1; n <= 9; n++) {
      if (isValidAt(g, i, n)) {
        g[i] = n
        if (rec()) return true
        g[i] = 0
      }
    }
    return false
  }
  return rec() ? g : null
}

function countSolutions(src, limit) {
  const cap = limit || 2
  const g = src.slice()
  let count = 0
  function rec() {
    if (count >= cap) return
    const i = g.indexOf(0)
    if (i < 0) { count += 1; return }
    for (let n = 1; n <= 9; n++) {
      if (isValidAt(g, i, n)) {
        g[i] = n
        rec()
        g[i] = 0
      }
    }
  }
  rec()
  return count
}

const PUZZLES = BANK.map((p) => {
  const givens = parse81(p.givens)
  const n = countSolutions(givens, 2)
  const solution = solveGrid(givens)
  return { id: p.id, diff: p.diff, givens, solution, unique: n === 1 && !!solution }
}).filter((p) => p.unique)

function loadBest() {
  try {
    const raw = localStorage.getItem(KEYS.best)
    const o = raw ? JSON.parse(raw) : {}
    return {
      easy: Number(o && o.easy) > 0 ? Number(o.easy) : 0,
      medium: Number(o && o.medium) > 0 ? Number(o.medium) : 0,
    }
  } catch {
    showToast('本地数据读取失败')
    return { easy: 0, medium: 0 }
  }
}
function saveBest(b) {
  try { localStorage.setItem(KEYS.best, JSON.stringify(b)); return true }
  catch { showToast('本地保存失败，空间可能已满'); return false }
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

if (!PUZZLES.length) showToast('题库无效，请重装此应用')

let best = loadBest()
let diff = 'easy'
let puzzle = null
/** @type {number[]} */
let values = []
/** @type {number[][]} */
let notes = []
let selected = -1
let noteMode = false
let won = false
let elapsed = 0
let ticking = false
let lastTick = 0
let raf = 0
let lastId = ''

function fmt(sec) {
  const s = Math.max(0, Math.floor(sec))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}

function peers(i) {
  const r = Math.floor(i / 9)
  const c = i % 9
  const out = []
  for (let k = 0; k < 81; k++) {
    if (k === i) continue
    const rr = Math.floor(k / 9)
    const cc = k % 9
    if (rr === r || cc === c || (Math.floor(rr / 3) === Math.floor(r / 3) && Math.floor(cc / 3) === Math.floor(c / 3))) {
      out.push(k)
    }
  }
  return out
}

function conflictSet() {
  const bad = new Set()
  for (let i = 0; i < 81; i++) {
    const n = values[i]
    if (!n) continue
    peers(i).forEach((k) => {
      if (values[k] === n) { bad.add(i); bad.add(k) }
    })
  }
  return bad
}

function pickPuzzle(preferDiff, avoidId) {
  const pool = PUZZLES.filter((p) => p.diff === preferDiff && p.id !== avoidId)
  const src = pool.length ? pool : PUZZLES.filter((p) => p.id !== avoidId)
  const list = src.length ? src : PUZZLES
  return list[Math.floor(Math.random() * list.length)]
}

function fresh(nextDiff, avoidId) {
  if (raf) cancelAnimationFrame(raf)
  diff = nextDiff || diff
  puzzle = pickPuzzle(diff, avoidId || lastId)
  if (!puzzle) return
  lastId = puzzle.id
  values = puzzle.givens.slice()
  notes = Array.from({ length: 81 }, () => [])
  selected = -1
  won = false
  elapsed = 0
  ticking = false
  lastTick = 0
  render()
  byId('status').textContent = (diff === 'easy' ? '容易' : '中等') + ' · 点一格再点数字'
}

function startClock() {
  if (ticking || won) return
  ticking = true
  lastTick = 0
  const loop = (ts) => {
    if (!ticking) return
    if (!lastTick) lastTick = ts
    elapsed += Math.min(0.25, (ts - lastTick) / 1000)
    lastTick = ts
    byId('timer').textContent = fmt(elapsed)
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)
}

function finish() {
  won = true
  ticking = false
  if (raf) cancelAnimationFrame(raf)
  const t = Math.floor(elapsed)
  const prev = best[diff] || 0
  if (!prev || t < prev) {
    best[diff] = t
    saveBest(best)
    showToast('完成 · 新最佳 ' + fmt(t))
  } else {
    showToast('完成 · ' + fmt(t) + '（最佳 ' + fmt(prev) + '）')
  }
  byId('status').textContent = '已填完，无冲突'
  render()
}

function maybeWin() {
  if (values.some((n) => !n)) return
  if (conflictSet().size) return
  if (puzzle.solution && values.some((n, i) => n !== puzzle.solution[i])) return
  finish()
}

function place(n) {
  if (won || selected < 0) { showToast('先点一格'); return }
  if (puzzle.givens[selected]) { showToast('这是题目数字'); return }
  startClock()
  if (noteMode) {
    values[selected] = 0
    const row = notes[selected]
    const i = row.indexOf(n)
    if (i >= 0) row.splice(i, 1)
    else { row.push(n); row.sort() }
  } else {
    values[selected] = values[selected] === n ? 0 : n
    notes[selected] = []
  }
  render()
  maybeWin()
}

function clearCell() {
  if (won || selected < 0) { showToast('先点一格'); return }
  if (puzzle.givens[selected]) { showToast('题目格不能清'); return }
  values[selected] = 0
  notes[selected] = []
  render()
}

function render() {
  const board = byId('board')
  board.textContent = ''
  const bad = conflictSet()
  const selVal = selected >= 0 ? values[selected] : 0
  for (let i = 0; i < 81; i++) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'cell'
    btn.setAttribute('role', 'gridcell')
    const r = Math.floor(i / 9) + 1
    const c = (i % 9) + 1
    btn.setAttribute('aria-label', r + ' 行 ' + c + ' 列')
    if (puzzle.givens[i]) btn.classList.add('is-given')
    if (i === selected) btn.classList.add('is-sel')
    if (bad.has(i)) btn.classList.add('is-conflict')
    else if (selVal && values[i] === selVal) btn.classList.add('is-same')
    if (values[i]) {
      btn.textContent = String(values[i])
    } else if (notes[i].length) {
      btn.classList.add('is-notes')
      for (let n = 1; n <= 9; n++) {
        const s = document.createElement('span')
        s.textContent = notes[i].includes(n) ? String(n) : ''
        btn.appendChild(s)
      }
    }
    btn.addEventListener('click', () => {
      selected = i
      render()
    })
    board.appendChild(btn)
  }
  byId('timer').textContent = fmt(elapsed)
  const b = best[diff]
  byId('best').textContent = b ? fmt(b) : '—'
  document.querySelectorAll('#diff-row .chip').forEach((el) => {
    el.classList.toggle('is-on', el.getAttribute('data-diff') === diff)
  })
  byId('btn-notes').textContent = noteMode ? '笔记开' : '笔记关'
  byId('btn-notes').setAttribute('aria-pressed', noteMode ? 'true' : 'false')
}

document.querySelectorAll('#diff-row .chip').forEach((el) => {
  el.addEventListener('click', () => {
    const next = el.getAttribute('data-diff')
    if (next === diff && !won && values.some((n, i) => n && !puzzle.givens[i])) {
      showToast('当前题未完成，点「新题」再换')
      return
    }
    fresh(next)
    showToast(next === 'easy' ? '容易题' : '中等题')
  })
})
document.querySelectorAll('#pad .pad-key').forEach((el) => {
  el.addEventListener('click', () => place(Number(el.getAttribute('data-n'))))
})
byId('btn-notes').addEventListener('click', () => {
  noteMode = !noteMode
  render()
  showToast(noteMode ? '笔记开：点数字做标记' : '笔记关：点数字填入')
})
byId('btn-clear').addEventListener('click', clearCell)
byId('btn-check').addEventListener('click', () => {
  const n = conflictSet().size
  if (n) showToast('有 ' + n + ' 格互相冲突')
  else if (values.every((v) => v)) showToast('没有冲突，已填满')
  else showToast('目前没有冲突')
  render()
})
byId('btn-new').addEventListener('click', () => {
  fresh(diff, lastId)
  showToast('新题已开')
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ticking) lastTick = 0
})

fresh('easy')
