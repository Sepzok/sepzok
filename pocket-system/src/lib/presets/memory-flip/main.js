/**
 * 翻牌配对 — Night Orchard · pocket-memory-flip-*
 */
const PREFIX = 'pocket-memory-flip-'
const KEYS = { best: PREFIX + 'best' }
const SYMBOLS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']

function byId(id) { return document.getElementById(id) }
let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2200)
}

function loadBest() {
  try {
    const raw = localStorage.getItem(KEYS.best)
    return raw ? JSON.parse(raw) : {}
  } catch { return {} }
}
function saveBest(map) {
  try { localStorage.setItem(KEYS.best, JSON.stringify(map)); return true }
  catch { showToast('本地保存失败'); return false }
}

function shuffle(arr) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

let pairs = 8
let cards = []
let open = []
let moves = 0
let matched = 0
let lock = false
let startedAt = 0
let timerId = null
let bestMap = loadBest()

function formatTime(sec) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m + ':' + String(s).padStart(2, '0')
}

function stopTimer() {
  if (timerId) { clearInterval(timerId); timerId = null }
}

function tick() {
  if (!startedAt) return
  const sec = Math.floor((Date.now() - startedAt) / 1000)
  byId('timer').textContent = formatTime(sec)
}

function renderBest() {
  const b = bestMap[String(pairs)]
  byId('best').textContent = b
    ? '最佳 ' + b.moves + ' 步 · ' + formatTime(b.sec)
    : '最佳 —'
}

function syncDiff() {
  document.querySelectorAll('#diff-row .chip').forEach((c) => {
    c.classList.toggle('is-on', Number(c.getAttribute('data-pairs')) === pairs)
  })
}

function newGame() {
  stopTimer()
  startedAt = 0
  moves = 0
  matched = 0
  open = []
  lock = false
  byId('moves').textContent = '0'
  byId('timer').textContent = '0:00'
  const syms = SYMBOLS.slice(0, pairs)
  const deck = shuffle(syms.concat(syms)).map((s, i) => ({ id: i, sym: s, up: false, matched: false }))
  cards = deck
  const board = byId('board')
  board.classList.toggle('cols-5', pairs === 10)
  board.textContent = ''
  cards.forEach((c, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'card'
    btn.setAttribute('role', 'gridcell')
    btn.setAttribute('aria-label', '未翻开')
    const face = document.createElement('span')
    face.className = 'face'
    face.textContent = c.sym
    btn.appendChild(face)
    btn.addEventListener('click', () => flip(idx))
    board.appendChild(btn)
  })
  renderBest()
  syncDiff()
}

function paint() {
  const nodes = byId('board').children
  cards.forEach((c, i) => {
    const el = nodes[i]
    el.classList.toggle('is-up', c.up || c.matched)
    el.classList.toggle('is-matched', c.matched)
    el.setAttribute('aria-label', c.matched ? '已配对 ' + c.sym : c.up ? c.sym : '未翻开')
  })
}

function flip(idx) {
  const c = cards[idx]
  if (lock || c.up || c.matched) return
  if (!startedAt) {
    startedAt = Date.now()
    timerId = setInterval(tick, 250)
  }
  c.up = true
  open.push(idx)
  paint()
  if (open.length < 2) return
  moves += 1
  byId('moves').textContent = String(moves)
  const [a, b] = open
  if (cards[a].sym === cards[b].sym) {
    cards[a].matched = true
    cards[b].matched = true
    open = []
    matched += 1
    paint()
    if (matched >= pairs) {
      stopTimer()
      const sec = Math.floor((Date.now() - startedAt) / 1000)
      const key = String(pairs)
      const prev = bestMap[key]
      if (!prev || moves < prev.moves || (moves === prev.moves && sec < prev.sec)) {
        bestMap[key] = { moves, sec }
        saveBest(bestMap)
      }
      renderBest()
      showToast('完成 · ' + moves + ' 步 · ' + formatTime(sec))
    }
    return
  }
  lock = true
  window.setTimeout(() => {
    cards[a].up = false
    cards[b].up = false
    open = []
    lock = false
    paint()
  }, 520)
}

byId('diff-row').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip')
  if (!btn) return
  pairs = Number(btn.getAttribute('data-pairs')) || 8
  newGame()
})
byId('btn-new').addEventListener('click', () => { newGame(); showToast('新局开始') })

newGame()
