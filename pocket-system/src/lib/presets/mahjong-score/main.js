/**
 * 麻将计分桌 — 四座位毡桌 + 番型结算 + 圈史
 */
const PREFIX = 'pocket-mahjong-score-'
const KEYS = { state: PREFIX + 'state', seeded: PREFIX + 'seeded' }
const DEFAULT_NAMES = ['东家', '南家', '西家', '北家']
const SEAT_ORDER = [0, 1, 2, 3] // N E S W mapped in HTML data-i
const FANS = [
  { id: 'ping', label: '平胡', delta: 1 },
  { id: 'zimo', label: '自摸', delta: 1 },
  { id: 'menqing', label: '门清', delta: 1 },
  { id: 'duidui', label: '对对胡', delta: 2 },
  { id: 'gang', label: '杠上花', delta: 2 },
  { id: 'qidui', label: '七对', delta: 4 },
  { id: 'qing', label: '清一色', delta: 4 },
  { id: 'haidilao', label: '海底捞', delta: 2 },
]

function byId(id) { return document.getElementById(id) }

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2400)
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch { showToast('本地数据读取失败'); return fallback }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch { showToast('本地保存失败，空间可能已满'); return false }
}

function defaultState() {
  return { names: DEFAULT_NAMES.slice(), scores: [0, 0, 0, 0], history: [] }
}

function normalize(raw) {
  const base = defaultState()
  if (!raw || typeof raw !== 'object') return base
  const names = Array.isArray(raw.names) ? raw.names.map(String) : base.names.slice()
  while (names.length < 4) names.push(DEFAULT_NAMES[names.length])
  const scores = Array.isArray(raw.scores) ? raw.scores.map((n) => Number(n) || 0) : base.scores.slice()
  while (scores.length < 4) scores.push(0)
  return { names: names.slice(0, 4), scores: scores.slice(0, 4), history: Array.isArray(raw.history) ? raw.history : [] }
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.state, null)
  if (!existing) {
    const seeded = defaultState()
    seeded.history = [{
      round: 1, winner: 0, winnerName: '东家', delta: 2,
      labels: ['平胡', '自摸'], at: Date.now() - 3600000,
    }]
    seeded.scores = [6, -2, -2, -2]
    saveJSON(KEYS.state, seeded)
  }
  localStorage.setItem(KEYS.seeded, '1')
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
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement) || !t.matches('input')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

let state = normalize(loadJSON(KEYS.state, null))
let winner = 0
let activeFans = new Set()
let pendingExtra = 0
let view = 'table'

function persist() { return saveJSON(KEYS.state, state) }

function fanTotal() {
  let sum = pendingExtra
  for (const f of FANS) if (activeFans.has(f.id)) sum += f.delta
  return sum
}

function setView(next) {
  view = next
  byId('app').dataset.view = next
  byId('view-table').hidden = next !== 'table'
  byId('view-history').hidden = next !== 'history'
}

function renderSeats() {
  document.querySelectorAll('.seat').forEach((slot) => {
    const i = Number(slot.dataset.i)
    slot.textContent = ''
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'seat-btn' + (winner === i ? ' is-winner' : '')
    btn.setAttribute('aria-pressed', winner === i ? 'true' : 'false')
    const name = document.createElement('p'); name.className = 'seat-name'; name.textContent = state.names[i]
    const score = document.createElement('p'); score.className = 'seat-score'; score.textContent = String(state.scores[i])
    const input = document.createElement('input')
    input.className = 'name-input'; input.value = state.names[i]; input.maxLength = 8
    input.setAttribute('aria-label', '座位' + (i + 1) + '名称')
    input.addEventListener('click', (e) => e.stopPropagation())
    input.addEventListener('change', () => {
      state.names[i] = (input.value.trim() || DEFAULT_NAMES[i]).slice(0, 8)
      persist(); renderSeats(); updateCenter(); showToast('已更新昵称')
    })
    btn.appendChild(name); btn.appendChild(score); btn.appendChild(input)
    btn.addEventListener('click', () => {
      winner = i; renderSeats(); updateCenter(); showToast('赢家：' + state.names[i])
    })
    slot.appendChild(btn)
  })
}

function updateCenter() {
  byId('winner-name').textContent = state.names[winner]
  const d = fanTotal()
  byId('pending-delta').textContent = '预计 ' + (d >= 0 ? '+' : '') + d + '（三家分摊）'
}

function renderFans() {
  const root = byId('fan-grid')
  root.textContent = ''
  FANS.forEach((f) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'fan' + (activeFans.has(f.id) ? ' is-on' : '')
    b.setAttribute('aria-pressed', activeFans.has(f.id) ? 'true' : 'false')
    b.appendChild(document.createTextNode(f.label))
    const small = document.createElement('small'); small.textContent = '+' + f.delta
    b.appendChild(small)
    b.addEventListener('click', () => {
      if (activeFans.has(f.id)) activeFans.delete(f.id)
      else activeFans.add(f.id)
      renderFans(); updateCenter()
    })
    root.appendChild(b)
  })
}

function renderHistory() {
  const ul = byId('history')
  const empty = byId('history-empty')
  ul.textContent = ''
  byId('round-count').textContent = state.history.length + ' 圈'
  if (!state.history.length) { empty.hidden = false; return }
  empty.hidden = true
  state.history.slice().reverse().forEach((h) => {
    const li = document.createElement('li')
    const left = document.createElement('div')
    left.textContent = '第 ' + h.round + ' 圈 · ' + (h.winnerName || '赢家') + ' · ' + (h.labels.length ? h.labels.join('、') : '自定义')
    const right = document.createElement('div'); right.className = 'delta'; right.textContent = '+' + h.delta
    li.appendChild(left); li.appendChild(right)
    ul.appendChild(li)
  })
}

function commitRound() {
  const delta = fanTotal()
  if (!delta) { showToast('请先选择番型或自定义分'); return }
  const others = [0, 1, 2, 3].filter((i) => i !== winner)
  state.scores[winner] += delta * others.length
  for (const i of others) state.scores[i] -= delta
  const labels = FANS.filter((f) => activeFans.has(f.id)).map((f) => f.label)
  if (pendingExtra) labels.push('自定义' + (pendingExtra > 0 ? '+' : '') + pendingExtra)
  state.history.push({
    round: state.history.length + 1,
    winner, winnerName: state.names[winner], delta, labels, at: Date.now(),
  })
  activeFans = new Set(); pendingExtra = 0
  byId('custom-delta').value = '1'
  persist(); renderSeats(); renderFans(); renderHistory(); updateCenter()
  showToast('已记入第 ' + state.history.length + ' 圈')
}

renderSeats(); renderFans(); renderHistory(); updateCenter()

byId('btn-plus').addEventListener('click', () => {
  const n = Number(byId('custom-delta').value)
  if (!Number.isFinite(n) || n === 0) { showToast('自定义分无效'); return }
  pendingExtra += Math.abs(n); updateCenter(); showToast('自定义已累加')
})
byId('btn-minus').addEventListener('click', () => {
  const n = Number(byId('custom-delta').value)
  if (!Number.isFinite(n) || n === 0) { showToast('自定义分无效'); return }
  pendingExtra -= Math.abs(n); updateCenter(); showToast('自定义已累减')
})
function undoLastRound() {
  const last = state.history[state.history.length - 1]
  if (!last) { showToast('没有可撤销的圈'); return }
  const others = [0, 1, 2, 3].filter((i) => i !== last.winner)
  const delta = Number(last.delta) || 0
  state.scores[last.winner] -= delta * others.length
  for (const i of others) state.scores[i] += delta
  state.history.pop()
  // renumber remaining rounds
  state.history.forEach((h, idx) => { h.round = idx + 1 })
  persist(); renderSeats(); renderFans(); renderHistory(); updateCenter()
  showToast('已撤销上一圈')
}

byId('btn-commit').addEventListener('click', commitRound)
byId('btn-undo').addEventListener('click', undoLastRound)
byId('btn-history').addEventListener('click', () => { renderHistory(); setView('history') })
byId('btn-back-table').addEventListener('click', () => setView('table'))
byId('btn-reset').addEventListener('click', () => {
  if (!window.confirm('清空全部分数与圈史？此操作不可撤销。')) return
  state = defaultState(); activeFans = new Set(); pendingExtra = 0; winner = 0
  persist(); renderSeats(); renderFans(); renderHistory(); updateCenter()
  showToast('对局已清空')
})
