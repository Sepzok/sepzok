/**
 * 象棋残局馆 — lobby → play, wood board, Chinese piece glyphs
 */
const PREFIX = 'pocket-xiangqi-drill-'
const KEYS = { progress: PREFIX + 'progress', last: PREFIX + 'last-pos', seeded: PREFIX + 'seeded' }

const COLS = 9
const ROWS = 10
const LABELS = {
  K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵',
  k: '将', a: '士', b: '象', n: '马', r: '车', c: '炮', p: '卒',
}

function place(list) {
  const b = Array.from({ length: ROWS }, () => Array(COLS).fill(null))
  for (const [p, x, y] of list) b[y][x] = p
  return b
}

const POSITIONS = [
  { id: 'rook-mate', title: '单车破士', hint: '红车破士门，逼将入死角。', level: '入门', board: place([['k',4,0],['a',3,0],['K',4,9],['R',4,7]]) },
  { id: 'two-rook', title: '双车错杀', hint: '双车错位，封死将路。', level: '入门', board: place([['k',4,1],['a',5,0],['K',4,9],['R',0,1],['R',8,2]]) },
  { id: 'horse-pawn', title: '马兵巧胜', hint: '马控点，兵推进，逼将离宫。', level: '进阶', board: place([['k',4,0],['a',5,0],['K',4,9],['N',3,2],['P',4,3]]) },
  { id: 'cannon-smother', title: '闷宫炮', hint: '炮打闷宫：注意士的遮挡。', level: '进阶', board: place([['k',4,0],['a',3,0],['a',5,0],['K',4,9],['C',4,7],['R',0,0]]) },
  { id: 'chariot-cannon', title: '车炮抽杀', hint: '车炮配合，抽将带吃。', level: '挑战', board: place([['k',3,0],['r',4,0],['K',4,9],['R',3,9],['C',3,5]]) },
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
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2400)
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    showToast('本地数据读取失败')
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    showToast('本地保存失败，空间可能已满')
    return false
  }
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  if (!loadJSON(KEYS.progress, null)) saveJSON(KEYS.progress, { cleared: {} })
  localStorage.setItem(KEYS.seeded, '1')
}

function cloneBoard(b) { return b.map((row) => row.slice()) }
function isRed(p) { return !!p && p === p.toUpperCase() }
function inBounds(x, y) { return x >= 0 && x < COLS && y >= 0 && y < ROWS }
function inPalace(x, y, red) {
  if (x < 3 || x > 5) return false
  return red ? y >= 7 && y <= 9 : y >= 0 && y <= 2
}
function findKing(board, red) {
  const target = red ? 'K' : 'k'
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (board[y][x] === target) return { x, y }
  return null
}
function kingsFacing(board) {
  const rk = findKing(board, true)
  const bk = findKing(board, false)
  if (!rk || !bk || rk.x !== bk.x) return false
  const x = rk.x, lo = Math.min(rk.y, bk.y), hi = Math.max(rk.y, bk.y)
  for (let y = lo + 1; y < hi; y++) if (board[y][x]) return false
  return true
}
function rayMoves(board, x, y, red, dirs, limited) {
  const out = []
  for (const [dx, dy] of dirs) {
    let cx = x + dx, cy = y + dy, steps = 0
    while (inBounds(cx, cy)) {
      steps += 1
      const t = board[cy][cx]
      if (!t) out.push({ x: cx, y: cy })
      else { if (isRed(t) !== red) out.push({ x: cx, y: cy }); break }
      if (limited && steps >= limited) break
      cx += dx; cy += dy
    }
  }
  return out
}
function legalMoves(board, x, y) {
  const p = board[y][x]
  if (!p) return []
  const red = isRed(p)
  const type = p.toUpperCase()
  let moves = []
  if (type === 'R') moves = rayMoves(board, x, y, red, [[1,0],[-1,0],[0,1],[0,-1]])
  else if (type === 'C') {
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      let cx = x + dx, cy = y + dy, jumped = false
      while (inBounds(cx, cy)) {
        const t = board[cy][cx]
        if (!jumped) { if (!t) moves.push({ x: cx, y: cy }); else jumped = true }
        else { if (t) { if (isRed(t) !== red) moves.push({ x: cx, y: cy }); break } }
        cx += dx; cy += dy
      }
    }
  } else if (type === 'N') {
    for (const [dx, dy, bx, by] of [[1,-2,0,-1],[-1,-2,0,-1],[1,2,0,1],[-1,2,0,1],[2,-1,1,0],[2,1,1,0],[-2,-1,-1,0],[-2,1,-1,0]]) {
      if (!inBounds(x + bx, y + by) || board[y + by][x + bx]) continue
      const nx = x + dx, ny = y + dy
      if (!inBounds(nx, ny)) continue
      const t = board[ny][nx]
      if (!t || isRed(t) !== red) moves.push({ x: nx, y: ny })
    }
  } else if (type === 'B') {
    for (const [dx, dy, ex, ey] of [[2,2,1,1],[2,-2,1,-1],[-2,2,-1,1],[-2,-2,-1,-1]]) {
      const nx = x + dx, ny = y + dy
      if (!inBounds(nx, ny) || board[y + ey][x + ex]) continue
      if (red && ny < 5) continue
      if (!red && ny > 4) continue
      const t = board[ny][nx]
      if (!t || isRed(t) !== red) moves.push({ x: nx, y: ny })
    }
  } else if (type === 'A') {
    for (const [dx, dy] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nx = x + dx, ny = y + dy
      if (!inBounds(nx, ny) || !inPalace(nx, ny, red)) continue
      const t = board[ny][nx]
      if (!t || isRed(t) !== red) moves.push({ x: nx, y: ny })
    }
  } else if (type === 'K') {
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, ny = y + dy
      if (!inBounds(nx, ny) || !inPalace(nx, ny, red)) continue
      const t = board[ny][nx]
      if (!t || isRed(t) !== red) moves.push({ x: nx, y: ny })
    }
  } else if (type === 'P') {
    const forward = red ? -1 : 1
    const fy = y + forward
    if (inBounds(x, fy)) {
      const t = board[fy][x]
      if (!t || isRed(t) !== red) moves.push({ x, y: fy })
    }
    if (red ? y <= 4 : y >= 5) {
      for (const dx of [-1, 1]) {
        const nx = x + dx
        if (!inBounds(nx, y)) continue
        const t = board[y][nx]
        if (!t || isRed(t) !== red) moves.push({ x: nx, y })
      }
    }
  }
  return moves.filter((m) => {
    const next = cloneBoard(board)
    next[m.y][m.x] = p
    next[y][x] = null
    if (!findKing(next, red)) return false
    if (kingsFacing(next)) return false
    return true
  })
}
function allSideMoves(board, red) {
  const list = []
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const p = board[y][x]
    if (!p || isRed(p) !== red) continue
    for (const m of legalMoves(board, x, y)) list.push({ fromX: x, fromY: y, toX: m.x, toY: m.y })
  }
  return list
}
function inCheck(board, red) {
  const king = findKing(board, red)
  if (!king) return true
  return allSideMoves(board, !red).some((m) => m.toX === king.x && m.toY === king.y)
}
function isCheckmate(board, red) {
  return inCheck(board, red) && allSideMoves(board, red).length === 0
}
function applyMove(board, fromX, fromY, toX, toY) {
  const next = cloneBoard(board)
  next[toY][toX] = next[fromY][fromX]
  next[fromY][fromX] = null
  return next
}
function blackReply(board) {
  const moves = allSideMoves(board, false)
  if (!moves.length) return null
  const captures = moves.filter((m) => board[m.toY][m.toX])
  const pool = captures.length ? captures : moves
  const pick = pool[(Math.random() * pool.length) | 0]
  return applyMove(board, pick.fromX, pick.fromY, pick.toX, pick.toY)
}

function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) { root.style.setProperty('--vvh', window.innerHeight + 'px'); return }
    root.style.setProperty('--vvh', vv.height + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.addEventListener('resize', apply)
}

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

ensureSeed()
installKeyboardAssist()

let progress = loadJSON(KEYS.progress, { cleared: {} })
if (!progress || typeof progress !== 'object') progress = { cleared: {} }
if (!progress.cleared || typeof progress.cleared !== 'object') progress.cleared = {}

let view = 'lobby'
let posIndex = 0
let board = cloneBoard(POSITIONS[0].board)
let history = []
let selected = null
let legal = []
let over = null
let redTurn = true

const canvas = byId('board')
const ctx = canvas.getContext('2d')

function clearedCount() {
  return POSITIONS.filter((p) => progress.cleared[p.id]).length
}

function setView(next) {
  view = next
  byId('app').dataset.view = next
  byId('view-lobby').hidden = next !== 'lobby'
  byId('view-play').hidden = next !== 'play'
}

function renderLobby() {
  byId('lobby-progress').textContent = '通关 ' + clearedCount() + '/' + POSITIONS.length
  const ul = byId('pos-list')
  ul.textContent = ''
  POSITIONS.forEach((pos, i) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'pos-card' + (progress.cleared[pos.id] ? ' is-cleared' : '')
    const left = document.createElement('div')
    const name = document.createElement('p')
    name.className = 'pos-name'
    name.textContent = pos.title
    const desc = document.createElement('p')
    desc.className = 'pos-desc'
    desc.textContent = pos.hint
    left.appendChild(name)
    left.appendChild(desc)
    const meta = document.createElement('span')
    meta.className = 'pos-meta'
    meta.textContent = progress.cleared[pos.id] ? '已通关' : pos.level
    btn.appendChild(left)
    btn.appendChild(meta)
    btn.addEventListener('click', () => openPlay(i))
    li.appendChild(btn)
    ul.appendChild(li)
  })
}

function openPlay(i) {
  posIndex = i
  saveJSON(KEYS.last, posIndex)
  resetPosition()
  setView('play')
  showToast('开始：' + POSITIONS[i].title)
}

function resetPosition() {
  board = cloneBoard(POSITIONS[posIndex].board)
  history = []
  selected = null
  legal = []
  over = null
  redTurn = true
  byId('pos-title').textContent = POSITIONS[posIndex].title
  byId('pos-hint').textContent = POSITIONS[posIndex].hint
  byId('side-label').textContent = '红方行棋'
  byId('btn-next').disabled = posIndex >= POSITIONS.length - 1
  draw()
}

function cellSize() {
  return Math.min(canvas.width / (COLS + 0.6), canvas.height / (ROWS + 0.6))
}
function origin(cs) {
  return { ox: (canvas.width - cs * (COLS - 1)) / 2, oy: (canvas.height - cs * (ROWS - 1)) / 2 }
}

function draw() {
  const cs = cellSize()
  const { ox, oy } = origin(cs)
  const line = cssVar('--color-board-line', '#5c3d22')
  const river = cssVar('--color-river', '#8b6914')
  const redC = cssVar('--color-red-piece', '#c4281c')
  const blackC = cssVar('--color-black-piece', '#1c1a18')
  const selectC = cssVar('--color-select', '#2f6fed')
  const legalC = cssVar('--color-legal', '#1f8a4c')

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height)
  g.addColorStop(0, cssVar('--color-board', '#d4b483'))
  g.addColorStop(1, '#c9a66b')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = line
  ctx.lineWidth = 1.5
  for (let y = 0; y < ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(ox, oy + y * cs); ctx.lineTo(ox + (COLS - 1) * cs, oy + y * cs); ctx.stroke()
  }
  for (let x = 0; x < COLS; x++) {
    ctx.beginPath(); ctx.moveTo(ox + x * cs, oy); ctx.lineTo(ox + x * cs, oy + 4 * cs); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(ox + x * cs, oy + 5 * cs); ctx.lineTo(ox + x * cs, oy + 9 * cs); ctx.stroke()
  }
  ;[[3,0,5,2],[5,0,3,2],[3,7,5,9],[5,7,3,9]].forEach(([x1,y1,x2,y2]) => {
    ctx.beginPath(); ctx.moveTo(ox + x1 * cs, oy + y1 * cs); ctx.lineTo(ox + x2 * cs, oy + y2 * cs); ctx.stroke()
  })
  ctx.fillStyle = river
  ctx.font = 'bold ' + Math.floor(cs * 0.38) + 'px ' + cssVar('--font-display', 'serif')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('楚 河', ox + 2 * cs, oy + 4.5 * cs)
  ctx.fillText('汉 界', ox + 6 * cs, oy + 4.5 * cs)

  for (const m of legal) {
    ctx.beginPath(); ctx.fillStyle = legalC; ctx.globalAlpha = 0.3
    ctx.arc(ox + m.x * cs, oy + m.y * cs, cs * 0.18, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1
  }
  if (selected) {
    ctx.beginPath(); ctx.strokeStyle = selectC; ctx.lineWidth = 3
    ctx.arc(ox + selected.x * cs, oy + selected.y * cs, cs * 0.42, 0, Math.PI * 2); ctx.stroke()
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const p = board[y][x]
    if (!p) continue
    const cx = ox + x * cs, cy = oy + y * cs, r = cs * 0.4
    ctx.beginPath()
    ctx.fillStyle = '#f7efe2'
    ctx.strokeStyle = isRed(p) ? redC : blackC
    ctx.lineWidth = 2.5
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill(); ctx.stroke()
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2); ctx.stroke()
    ctx.fillStyle = isRed(p) ? redC : blackC
    ctx.font = 'bold ' + Math.floor(cs * 0.48) + 'px ' + cssVar('--font-display', 'serif')
    ctx.fillText(LABELS[p] || p, cx, cy + 1)
  }
  if (over) {
    ctx.fillStyle = 'rgba(20,14,10,0.45)'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = '#fff8ee'
    ctx.font = 'bold ' + Math.floor(cs * 0.55) + 'px ' + cssVar('--font-display', 'serif')
    ctx.fillText(over === 'win' ? '红方胜' : '黑方胜', canvas.width / 2, canvas.height / 2)
  }
}

function hitCell(clientX, clientY) {
  const rect = canvas.getBoundingClientRect()
  const sx = canvas.width / rect.width, sy = canvas.height / rect.height
  const px = (clientX - rect.left) * sx, py = (clientY - rect.top) * sy
  const cs = cellSize(), { ox, oy } = origin(cs)
  const x = Math.round((px - ox) / cs), y = Math.round((py - oy) / cs)
  if (!inBounds(x, y)) return null
  return { x, y }
}

function markCleared() {
  const id = POSITIONS[posIndex].id
  progress.cleared[id] = true
  saveJSON(KEYS.progress, progress)
  renderLobby()
}

function tryMove(toX, toY) {
  if (!selected || over || !redTurn) return
  if (!legal.some((m) => m.x === toX && m.y === toY)) {
    selected = null; legal = []; draw(); return
  }
  history.push({ board: cloneBoard(board), redTurn })
  board = applyMove(board, selected.x, selected.y, toX, toY)
  selected = null; legal = []
  if (!findKing(board, false) || isCheckmate(board, false)) {
    over = 'win'; redTurn = false; byId('side-label').textContent = '红方胜'
    markCleared(); showToast('通关：' + POSITIONS[posIndex].title); draw(); return
  }
  redTurn = false
  byId('side-label').textContent = '黑方思考…'
  draw()
  window.setTimeout(() => {
    const next = blackReply(board)
    if (next) {
      history.push({ board: cloneBoard(board), redTurn: false })
      board = next
    }
    if (!findKing(board, true) || isCheckmate(board, true)) {
      over = 'lose'; byId('side-label').textContent = '黑方胜'; showToast('再试一局'); draw(); return
    }
    redTurn = true
    byId('side-label').textContent = inCheck(board, true) ? '红方被将，注意' : '红方行棋'
    draw()
  }, 220)
}

canvas.addEventListener('pointerdown', (e) => {
  if (over || view !== 'play') return
  const cell = hitCell(e.clientX, e.clientY)
  if (!cell) return
  const p = board[cell.y][cell.x]
  if (selected && legal.some((m) => m.x === cell.x && m.y === cell.y)) {
    tryMove(cell.x, cell.y); return
  }
  if (p && isRed(p) && redTurn) {
    selected = cell
    legal = legalMoves(board, cell.x, cell.y)
    draw()
  } else {
    selected = null; legal = []; draw()
  }
})

byId('btn-back').addEventListener('click', () => { setView('lobby'); renderLobby() })
byId('btn-undo').addEventListener('click', () => {
  if (!history.length) { showToast('没有可悔的棋'); return }
  const prev = history.pop()
  board = prev.board; redTurn = prev.redTurn; selected = null; legal = []; over = null
  byId('side-label').textContent = redTurn ? '红方行棋' : '黑方行棋'
  draw()
})
byId('btn-restart').addEventListener('click', () => { resetPosition(); showToast('已重来') })
byId('btn-next').addEventListener('click', () => {
  if (posIndex < POSITIONS.length - 1) openPlay(posIndex + 1)
})

renderLobby()
const savedLast = loadJSON(KEYS.last, null)
if (typeof savedLast === 'number' && savedLast >= 0 && savedLast < POSITIONS.length) posIndex = savedLast
