/**
 * 纸牌接龙 — 标准 Klondike：七列、四墩 A→K、牌堆翻一张
 * 桌面降序且红黑相间；收牌同花色升序。pocket-solitaire-klondike-*
 */
const PREFIX = 'pocket-solitaire-klondike-'
const KEYS = { stats: PREFIX + 'stats' }
const SUIT_NAME = ['黑桃', '红心', '梅花', '方块']
const RANK_NAME = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const FACE_UP_STEP = 20
const FACE_DOWN_STEP = 11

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
    if (!o || typeof o !== 'object') return { wins: 0 }
    return { wins: Number(o.wins) || 0 }
  } catch {
    showToast('本地数据读取失败')
    return { wins: 0 }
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

function isRed(suit) { return suit === 1 || suit === 3 }
function makeDeck() {
  const d = []
  for (let s = 0; s < 4; s++) {
    for (let r = 1; r <= 13; r++) d.push({ id: s * 13 + r, suit: s, rank: r, faceUp: false })
  }
  return d
}
function shuffle(list) {
  const d = list.slice()
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = d[i]; d[i] = d[j]; d[j] = t
  }
  return d
}

function freshDeal() {
  const deck = shuffle(makeDeck())
  const tableau = Array.from({ length: 7 }, () => [])
  let i = 0
  for (let col = 0; col < 7; col++) {
    for (let n = 0; n <= col; n++) {
      const c = deck[i++]
      tableau[col].push({ id: c.id, suit: c.suit, rank: c.rank, faceUp: n === col })
    }
  }
  const stock = deck.slice(i).map((c) => ({ id: c.id, suit: c.suit, rank: c.rank, faceUp: false }))
  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    moves: 0,
    won: false,
  }
}

function isValidRun(cards) {
  if (!cards.length) return false
  for (let i = 0; i < cards.length; i++) {
    if (!cards[i].faceUp) return false
    if (i === 0) continue
    const a = cards[i - 1]
    const b = cards[i]
    if (isRed(a.suit) === isRed(b.suit)) return false
    if (a.rank !== b.rank + 1) return false
  }
  return true
}

function canToFoundation(card, pile) {
  if (!pile.length) return card.rank === 1
  const top = pile[pile.length - 1]
  return top.suit === card.suit && card.rank === top.rank + 1
}

function canToTableau(card, pile) {
  if (!pile.length) return card.rank === 13
  const top = pile[pile.length - 1]
  return isRed(card.suit) !== isRed(top.suit) && card.rank === top.rank - 1
}

function homeCount(state) {
  return state.foundations.reduce((n, p) => n + p.length, 0)
}

let state = freshDeal()
let sel = null
let stats = loadStats()

function getSourceCards(source) {
  if (!source) return []
  if (source.kind === 'waste') {
    if (!state.waste.length) return []
    return [state.waste[state.waste.length - 1]]
  }
  if (source.kind === 'found') {
    const pile = state.foundations[source.i]
    if (!pile.length) return []
    return [pile[pile.length - 1]]
  }
  const col = state.tableau[source.col]
  const cards = col.slice(source.idx)
  return isValidRun(cards) ? cards : []
}

function sameSel(a, b) {
  if (!a || !b || a.kind !== b.kind) return false
  if (a.kind === 'waste') return true
  if (a.kind === 'found') return a.i === b.i
  return a.col === b.col && a.idx === b.idx
}

function takeSource(source, count) {
  if (source.kind === 'waste') state.waste.pop()
  else if (source.kind === 'found') state.foundations[source.i].pop()
  else state.tableau[source.col].splice(source.idx, count)
}

function flipExposed() {
  state.tableau.forEach((col) => {
    if (col.length && !col[col.length - 1].faceUp) col[col.length - 1].faceUp = true
  })
}

function checkWin() {
  if (homeCount(state) < 52) return
  state.won = true
  sel = null
  stats.wins += 1
  saveStats(stats)
  byId('win-lead').textContent = '用了 ' + state.moves + ' 步。本机已收齐 ' + stats.wins + ' 局。'
  byId('win-overlay').hidden = false
  byId('status').textContent = '四色都收到 K'
  showToast('收齐了')
}

function tryMove(source, dest) {
  if (state.won) return false
  const cards = getSourceCards(source)
  if (!cards.length) { showToast('这叠牌不能一起走'); return false }
  if (dest.kind === 'found') {
    if (cards.length !== 1) { showToast('收牌一次只能一张'); return false }
    if (!canToFoundation(cards[0], state.foundations[dest.i])) {
      showToast(state.foundations[dest.i].length ? '收牌须同花色、点数大 1' : '空墩只能先放 A')
      return false
    }
    takeSource(source, 1)
    state.foundations[dest.i].push(cards[0])
  } else {
    if (!canToTableau(cards[0], state.tableau[dest.col])) {
      showToast(state.tableau[dest.col].length ? '须红黑相间，且点数小 1' : '空列只能放 K')
      return false
    }
    takeSource(source, cards.length)
    state.tableau[dest.col].push(...cards)
  }
  flipExposed()
  state.moves += 1
  sel = null
  render()
  checkWin()
  return true
}

function tryAuto(source) {
  const cards = getSourceCards(source)
  if (cards.length !== 1) { showToast('只有单张才能直接收墩'); return false }
  for (let i = 0; i < 4; i++) {
    if (canToFoundation(cards[0], state.foundations[i])) {
      return tryMove(source, { kind: 'found', i })
    }
  }
  showToast('现在还不能收这张')
  return false
}

function drawStock() {
  if (state.won) return
  sel = null
  if (state.stock.length) {
    const c = state.stock.pop()
    c.faceUp = true
    state.waste.push(c)
    state.moves += 1
    render()
    return
  }
  if (state.waste.length) {
    state.stock = state.waste.slice().reverse().map((c) => ({
      id: c.id, suit: c.suit, rank: c.rank, faceUp: false,
    }))
    state.waste = []
    state.moves += 1
    render()
    showToast('牌堆已回炉，继续翻')
    return
  }
  showToast('没有可翻的牌')
}

function paintCard(el, card, selected) {
  el.className = 'card ' + (card.faceUp ? (isRed(card.suit) ? 'is-red' : 'is-black') : 'is-back')
  if (selected) el.classList.add('is-on')
  el.textContent = ''
  if (!card.faceUp) return
  const rank = document.createElement('span')
  rank.className = 'card-rank'
  rank.textContent = RANK_NAME[card.rank]
  const suit = document.createElement('span')
  suit.className = 'card-suit'
  suit.textContent = SUIT_NAME[card.suit]
  el.appendChild(rank)
  el.appendChild(suit)
}

function renderSlotCard(host, card, selected, emptyLabel) {
  host.textContent = ''
  host.className = 'slot' + (card ? ' has-card' : '')
  if (!card) {
    host.textContent = emptyLabel
    return
  }
  const face = document.createElement('div')
  paintCard(face, card, selected)
  face.style.position = 'relative'
  host.appendChild(face)
}

function onSourceTap(source) {
  if (state.won) return
  if (sel && sameSel(sel, source)) {
    tryAuto(source)
    return
  }
  if (sel) {
    if (source.kind === 'found') { tryMove(sel, source); return }
    if (source.kind === 'tab') {
      if (sel.kind === 'tab' && sel.col === source.col) {
        sel = source
        render()
        return
      }
      tryMove(sel, { kind: 'tab', col: source.col })
      return
    }
  }
  if (!getSourceCards(source).length) { showToast('这张还不能动'); return }
  sel = source
  render()
}

function render() {
  byId('moves').textContent = String(state.moves)
  byId('home').textContent = String(homeCount(state))
  if (!state.won) {
    byId('status').textContent = sel
      ? '已选中 · 再点目标墩，或再点一次尝试收牌'
      : '桌面降序红黑相间 · 收牌同花色从 A 到 K'
  }

  const stock = byId('stock')
  stock.textContent = ''
  stock.className = 'slot' + (state.stock.length ? ' has-card' : '')
  if (state.stock.length) {
    const back = document.createElement('div')
    back.className = 'card is-back'
    back.style.position = 'relative'
    stock.appendChild(back)
    const n = document.createElement('span')
    n.className = 'slot-count'
    n.textContent = String(state.stock.length)
    stock.appendChild(n)
  } else {
    stock.textContent = state.waste.length ? '回炉' : '空'
  }

  const wasteTop = state.waste.length ? state.waste[state.waste.length - 1] : null
  renderSlotCard(byId('waste'), wasteTop, !!(sel && sel.kind === 'waste'), '翻开')

  const foundHost = byId('foundations')
  foundHost.textContent = ''
  state.foundations.forEach((pile, i) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    const top = pile.length ? pile[pile.length - 1] : null
    renderSlotCard(btn, top, !!(sel && sel.kind === 'found' && sel.i === i), 'A')
    btn.setAttribute('aria-label', '收牌墩 ' + (i + 1))
    btn.addEventListener('click', () => {
      if (sel) tryMove(sel, { kind: 'found', i })
      else if (top) onSourceTap({ kind: 'found', i })
    })
    foundHost.appendChild(btn)
  })

  const tab = byId('tableau')
  tab.textContent = ''
  state.tableau.forEach((col, colIdx) => {
    const wrap = document.createElement('div')
    wrap.className = 'col'
    let y = 0
    if (!col.length) {
      const empty = document.createElement('button')
      empty.type = 'button'
      empty.className = 'slot-empty'
      empty.textContent = 'K'
      empty.setAttribute('aria-label', '空列，可放 K')
      empty.addEventListener('click', () => {
        if (sel) tryMove(sel, { kind: 'tab', col: colIdx })
        else showToast('空列只能放 K')
      })
      wrap.appendChild(empty)
    } else {
      col.forEach((card, idx) => {
        const el = card.faceUp ? document.createElement('button') : document.createElement('div')
        if (card.faceUp) el.type = 'button'
        paintCard(el, card, !!(sel && sel.kind === 'tab' && sel.col === colIdx && sel.idx === idx))
        if (idx === col.length - 1) el.classList.add('is-top')
        el.style.top = y + 'px'
        y += card.faceUp ? FACE_UP_STEP : FACE_DOWN_STEP
        if (card.faceUp) {
          el.addEventListener('click', () => onSourceTap({ kind: 'tab', col: colIdx, idx }))
        }
        wrap.appendChild(el)
      })
      wrap.style.height = (y + 36) + 'px'
    }
    tab.appendChild(wrap)
  })
}

function newDeal() {
  state = freshDeal()
  sel = null
  byId('win-overlay').hidden = true
  render()
  showToast('新开一局')
}

installViewport()
byId('stock').addEventListener('click', drawStock)
byId('waste').addEventListener('click', () => {
  if (!state.waste.length) { showToast('还没有翻开的牌'); return }
  onSourceTap({ kind: 'waste' })
})
byId('btn-deselect').addEventListener('click', () => {
  if (!sel) { showToast('当前没有选中'); return }
  sel = null
  render()
})
byId('btn-new').addEventListener('click', newDeal)
byId('btn-win-new').addEventListener('click', newDeal)
window.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'd' || e.key === 'D') {
    e.preventDefault()
    drawStock()
  }
})

render()
