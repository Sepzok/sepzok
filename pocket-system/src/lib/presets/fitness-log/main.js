/**
 * 健身打卡 — 周热力 + 容量 + 组间休息 + 今日/历史
 * storage: pocket-fitness-log-*
 */
const PREFIX = 'pocket-fitness-log-'
const KEYS = {
  logs: PREFIX + 'logs',
  seeded: PREFIX + 'seeded',
  rest: PREFIX + 'rest',
}
const MOVES = ['深蹲', '俯卧撑', '引体', '平板支撑', '自定义']
const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日']

function byId(id) { return document.getElementById(id) }
function uid() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7)
}

let toastTimer = null
function showToast(msg, kind) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false
  el.textContent = msg
  el.classList.toggle('is-err', kind === 'error')
  el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    el.classList.remove('is-on', 'is-err')
    el.hidden = true
  }, 2400)
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    showToast('本地数据读取失败', 'error')
    return fallback
  }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    showToast('本地保存失败，空间可能已满', 'error')
    return false
  }
}

function dayKey(d) {
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
}
function startOfWeek(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = x.getDay() || 7
  x.setDate(x.getDate() - day + 1)
  return x
}
function volumeOf(entry) {
  return Math.max(0, Number(entry.sets) || 0) * Math.max(0, Number(entry.reps) || 0)
}

function seedLogs() {
  const today = new Date()
  const y = new Date(today)
  y.setDate(y.getDate() - 1)
  return [
    {
      id: uid(),
      move: '深蹲',
      sets: 3,
      reps: 12,
      note: '自重',
      day: dayKey(y),
      at: Date.now() - 86400000,
    },
    {
      id: uid(),
      move: '俯卧撑',
      sets: 3,
      reps: 10,
      note: '',
      day: dayKey(today),
      at: Date.now() - 7200000,
    },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.logs, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.logs, seedLogs())
  localStorage.setItem(KEYS.seeded, '1')
}

function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vvh', window.innerHeight + 'px')
      return
    }
    root.style.setProperty('--vvh', vv.height + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.addEventListener('resize', apply)
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement) || !t.matches('input, textarea')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

/** @type {{ id: string, move: string, sets: number, reps: number, note?: string, day: string, at: number }[]} */
let logs = loadJSON(KEYS.logs, [])
if (!Array.isArray(logs)) logs = []
logs = logs.map((l) => ({
  id: String(l.id || uid()),
  move: String(l.move || '动作'),
  sets: Math.max(1, Number(l.sets) || 1),
  reps: Math.max(1, Number(l.reps) || 1),
  note: String(l.note || ''),
  day: String(l.day || dayKey(new Date())),
  at: Number(l.at) || Date.now(),
}))

let move = MOVES[0]
let sets = 3
let reps = 10
let view = 'today'
let restSec = Number(localStorage.getItem(KEYS.rest))
if (![0, 60, 90, 120].includes(restSec)) restSec = 60
let restLeft = 0
/** @type {ReturnType<typeof setInterval> | null} */
let restTimer = null

function persist() {
  const ok = saveJSON(KEYS.logs, logs)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function latestLog() {
  if (!logs.length) return null
  return logs.reduce((best, r) => (r.at > best.at ? r : best), logs[0])
}
function formatListPreview(row) {
  return row.move + ' · ' + row.sets + '×' + row.reps
}
function publishListPreview() {
  if (!hasListPreview()) return
  const row = latestLog()
  if (!row) {
    sepzok.listPreview.clear().catch(function () {})
    return
  }
  sepzok.listPreview.set({ text: formatListPreview(row), at: row.at }).catch(function () {})
}

function setView(next) {
  view = next
  byId('app').dataset.view = next
  byId('view-today').hidden = next !== 'today'
  byId('view-history').hidden = next !== 'history'
  document.querySelectorAll('.seg-btn').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.view === next)
  })
}

function renderMoves() {
  const row = byId('move-chips')
  row.textContent = ''
  MOVES.forEach((m) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip' + (move === m ? ' is-on' : '')
    b.textContent = m
    b.addEventListener('click', () => {
      move = m
      byId('custom-move-wrap').hidden = m !== '自定义'
      renderMoves()
    })
    row.appendChild(b)
  })
}

function renderRestChips() {
  document.querySelectorAll('#rest-chips .chip').forEach((b) => {
    b.classList.toggle('is-on', Number(b.getAttribute('data-rest')) === restSec)
  })
}

function heatClass(count) {
  if (count <= 0) return ''
  if (count === 1) return 'heat-1'
  if (count === 2) return 'heat-2'
  return 'heat-3'
}

function streakDays() {
  const days = new Set(logs.map((l) => l.day))
  let streak = 0
  const cursor = new Date()
  for (;;) {
    const key = dayKey(cursor)
    if (!days.has(key)) break
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

function renderWeek() {
  const root = byId('week')
  root.textContent = ''
  const start = startOfWeek(new Date())
  const today = dayKey(new Date())
  let activeDays = 0
  let weekVol = 0
  for (let i = 0; i < 7; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const key = dayKey(d)
    const dayLogs = logs.filter((l) => l.day === key)
    const count = dayLogs.length
    weekVol += dayLogs.reduce((s, l) => s + volumeOf(l), 0)
    if (count) activeDays += 1
    const cell = document.createElement('div')
    cell.className = 'day-cell ' + heatClass(count) + (key === today ? ' is-today' : '')
    cell.setAttribute('role', 'listitem')
    cell.innerHTML =
      '<span class="day-label">' +
      WEEK_LABELS[i] +
      '</span><span class="day-num">' +
      d.getDate() +
      '</span>'
    cell.title = count ? count + ' 条 · 容量 ' + dayLogs.reduce((s, l) => s + volumeOf(l), 0) : '无记录'
    root.appendChild(cell)
  }
  byId('week-stat').textContent = '本周 ' + activeDays + ' 天'
  byId('streak-stat').textContent = '连续 ' + streakDays() + ' 天'
  byId('week-volume').textContent = '容量 ' + weekVol
  const fill = Math.min(100, Math.round((weekVol / 600) * 100))
  byId('volume-fill').style.width = fill + '%'
}

function renderEntry(l, withDay) {
  const li = document.createElement('li')
  li.className = 'entry-item'
  const left = document.createElement('div')
  const t = document.createElement('p')
  t.className = 'entry-title'
  t.textContent = l.move
  const m = document.createElement('p')
  m.className = 'entry-meta'
  m.textContent =
    (withDay ? l.day + ' · ' : '') +
    l.sets +
    ' 组 × ' +
    l.reps +
    ' · 容量 ' +
    volumeOf(l)
  left.appendChild(t)
  left.appendChild(m)
  if (l.note) {
    const n = document.createElement('p')
    n.className = 'entry-note'
    n.textContent = l.note
    left.appendChild(n)
  }
  const del = document.createElement('button')
  del.type = 'button'
  del.className = 'btn btn-ghost btn-sm'
  del.textContent = '删除'
  del.addEventListener('click', () => {
    logs = logs.filter((x) => x.id !== l.id)
    if (persist()) {
      showToast('已删除')
      renderAll()
    }
  })
  li.appendChild(left)
  li.appendChild(del)
  return li
}

function renderToday() {
  const today = dayKey(new Date())
  const list = logs.filter((l) => l.day === today).slice().sort((a, b) => b.at - a.at)
  const vol = list.reduce((s, l) => s + volumeOf(l), 0)
  byId('today-count').textContent = list.length + ' 条 · 容量 ' + vol
  const ul = byId('today-list')
  const empty = byId('today-empty')
  ul.textContent = ''
  if (!list.length) {
    ul.hidden = true
    empty.hidden = false
    return
  }
  ul.hidden = false
  empty.hidden = true
  list.forEach((l) => ul.appendChild(renderEntry(l, false)))
}

function renderHistory() {
  const list = logs.slice().sort((a, b) => b.at - a.at).slice(0, 60)
  byId('history-count').textContent = list.length + ' 条'
  const ul = byId('history-list')
  const empty = byId('history-empty')
  ul.textContent = ''
  if (!list.length) {
    ul.hidden = true
    empty.hidden = false
    return
  }
  ul.hidden = false
  empty.hidden = true
  list.forEach((l) => ul.appendChild(renderEntry(l, true)))
}

function renderSteppers() {
  byId('sets-val').textContent = String(sets)
  byId('reps-val').textContent = String(reps)
}

function renderAll() {
  renderWeek()
  renderToday()
  renderHistory()
  renderSteppers()
  renderRestChips()
}

function stopRest() {
  if (restTimer) {
    clearInterval(restTimer)
    restTimer = null
  }
  restLeft = 0
  const el = byId('rest-countdown')
  el.hidden = true
  el.textContent = ''
}

function startRest() {
  stopRest()
  if (!restSec) return
  restLeft = restSec
  const el = byId('rest-countdown')
  el.hidden = false
  el.textContent = '休息 ' + restLeft + 's'
  restTimer = setInterval(() => {
    restLeft -= 1
    if (restLeft <= 0) {
      stopRest()
      showToast('休息结束，下一组')
      return
    }
    el.textContent = '休息 ' + restLeft + 's'
  }, 1000)
}

document.querySelectorAll('.seg-btn').forEach((b) => {
  b.addEventListener('click', () => setView(b.dataset.view))
})
byId('sets-minus').addEventListener('click', () => {
  sets = Math.max(1, sets - 1)
  renderSteppers()
})
byId('sets-plus').addEventListener('click', () => {
  sets = Math.min(20, sets + 1)
  renderSteppers()
})
byId('reps-minus').addEventListener('click', () => {
  reps = Math.max(1, reps - 1)
  renderSteppers()
})
byId('reps-plus').addEventListener('click', () => {
  reps = Math.min(100, reps + 1)
  renderSteppers()
})
byId('rest-chips').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip')
  if (!btn) return
  restSec = Number(btn.getAttribute('data-rest')) || 0
  localStorage.setItem(KEYS.rest, String(restSec))
  renderRestChips()
})
byId('btn-log').addEventListener('click', () => {
  let name = move
  if (move === '自定义') {
    name = (byId('custom-move').value || '').trim()
    if (!name) {
      showToast('请填写动作名', 'error')
      return
    }
  }
  const note = (byId('note').value || '').trim()
  logs.push({
    id: uid(),
    move: name,
    sets,
    reps,
    note,
    day: dayKey(new Date()),
    at: Date.now(),
  })
  if (!persist()) return
  showToast('已记下 ' + name + ' · 容量 ' + sets * reps)
  if (move === '自定义') byId('custom-move').value = ''
  byId('note').value = ''
  renderAll()
  startRest()
})
byId('btn-clear-all').addEventListener('click', () => {
  if (!logs.length) {
    showToast('本来就是空的')
    return
  }
  const ok = window.confirm('清空全部打卡记录？此操作不可撤销。')
  if (!ok) return
  logs = []
  if (!persist()) return
  // Keep seeded flag so we do not re-inject demo rows after user clears.
  localStorage.setItem(KEYS.seeded, '1')
  showToast('已清空')
  renderAll()
})

renderMoves()
renderAll()
publishListPreview()
