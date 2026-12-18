/**
 * 点阵习惯 — 最多 6 个习惯，当月点阵打卡
 * storage: pocket-habit-dots-*
 */
const PREFIX = 'pocket-habit-dots-'
const KEYS = { habits: PREFIX + 'habits', seeded: PREFIX + 'seeded' }
const MAX = 6
const WEEK = ['日', '一', '二', '三', '四', '五', '六']

function byId(id) { return document.getElementById(id) }
function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7)
}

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

function dayKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
function shiftDay(key, delta) {
  const d = parseDay(key)
  d.setDate(d.getDate() + delta)
  return dayKey(d)
}

function seedHabits() {
  const today = dayKey(new Date())
  const d1 = shiftDay(today, -1)
  const d2 = shiftDay(today, -2)
  const d3 = shiftDay(today, -3)
  return [
    { id: uid(), name: '早起', dots: [d3, d2, d1] },
    { id: uid(), name: '阅读', dots: [d2, today] },
    { id: uid(), name: '散步', dots: [d1] },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.habits, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.habits, seedHabits())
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
    if (!(t instanceof HTMLElement) || !t.matches('textarea, input')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

/** @type {{ id: string, name: string, dots: string[] }[]} */
let habits = loadJSON(KEYS.habits, [])
if (!Array.isArray(habits)) habits = []
habits = habits.slice(0, MAX).map((h) => ({
  id: String(h.id || uid()),
  name: String(h.name || '习惯').slice(0, 12),
  dots: Array.isArray(h.dots) ? h.dots.map(String) : [],
}))

/** @type {string | null} */
let editingId = null
let sheetMode = 'form'

function persist() {
  const ok = saveJSON(KEYS.habits, habits)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  if (!habits.length) return ''
  const today = dayKey(new Date())
  const marked = habits.filter((h) => h.dots.indexOf(today) >= 0).length
  let best = habits[0]
  let bestStreak = streakOf(best)
  habits.forEach((h) => {
    const s = streakOf(h)
    if (s > bestStreak) { best = h; bestStreak = s }
  })
  let line = '今日 ' + marked + '/' + habits.length + ' 已点'
  if (bestStreak > 0) line += ' · ' + best.name + '连续 ' + bestStreak + ' 天'
  return line
}
function publishListPreview() {
  if (!hasListPreview()) return
  const text = formatListPreview()
  if (!text) {
    sepzok.listPreview.clear().catch(function () {})
    return
  }
  sepzok.listPreview.set({ text: text }).catch(function () {})
}

function streakOf(h) {
  const set = {}
  h.dots.forEach((k) => { set[k] = true })
  let d = dayKey(new Date())
  if (!set[d]) {
    d = shiftDay(d, -1)
    if (!set[d]) return 0
  }
  let n = 0
  while (set[d]) { n += 1; d = shiftDay(d, -1) }
  return n
}
function monthFill(h, y, m) {
  const prefix = y + '-' + String(m).padStart(2, '0') + '-'
  return h.dots.filter((k) => k.indexOf(prefix) === 0).length
}

function openSheet(habit) {
  editingId = habit ? habit.id : null
  sheetMode = 'form'
  byId('sheet-form').hidden = false
  byId('sheet-confirm').hidden = true
  byId('sheet-title').textContent = habit ? '改习惯' : '新习惯'
  byId('btn-save').textContent = habit ? '保存' : '记下'
  byId('habit-name').value = habit ? habit.name : ''
  byId('btn-ask-remove').hidden = !habit
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  window.setTimeout(() => byId('habit-name').focus(), 50)
}
function closeSheet() {
  editingId = null
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
}

function render() {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth() + 1
  const today = dayKey(now)
  const daysInMonth = new Date(y, m, 0).getDate()
  const startPad = new Date(y, m - 1, 1).getDay()
  byId('month-label').textContent = y + ' / ' + String(m).padStart(2, '0') + '  ·  ' + habits.length + '/6'
  const root = byId('habit-list')
  const empty = byId('empty')
  root.textContent = ''
  if (!habits.length) { empty.hidden = false; return }
  empty.hidden = true
  habits.forEach((h) => {
    const card = document.createElement('article')
    card.className = 'habit'
    const top = document.createElement('div')
    top.className = 'habit-top'
    const left = document.createElement('div')
    const name = document.createElement('h2')
    name.className = 'habit-name'
    name.textContent = h.name
    const meta = document.createElement('p')
    meta.className = 'habit-meta'
    meta.textContent = '连续 ' + streakOf(h) + '  ·  本月 ' + monthFill(h, y, m) + '/' + daysInMonth
    left.appendChild(name); left.appendChild(meta)
    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'habit-edit'
    edit.textContent = '改'
    edit.addEventListener('click', () => openSheet(h))
    top.appendChild(left); top.appendChild(edit)
    const wd = document.createElement('div')
    wd.className = 'wd-row'
    WEEK.forEach((w) => {
      const s = document.createElement('span')
      s.className = 'wd'
      s.textContent = w
      wd.appendChild(s)
    })
    const grid = document.createElement('div')
    grid.className = 'dot-grid'
    for (let i = 0; i < startPad; i++) {
      const pad = document.createElement('span')
      pad.className = 'dot is-pad'
      grid.appendChild(pad)
    }
    const set = {}
    h.dots.forEach((k) => { set[k] = true })
    for (let day = 1; day <= daysInMonth; day++) {
      const key = y + '-' + String(m).padStart(2, '0') + '-' + String(day).padStart(2, '0')
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'dot' + (set[key] ? ' is-on' : '') + (key === today ? ' is-today' : '')
      btn.textContent = String(day)
      btn.setAttribute('aria-pressed', set[key] ? 'true' : 'false')
      btn.setAttribute('aria-label', h.name + ' ' + m + '月' + day + '日')
      btn.addEventListener('click', () => {
        if (set[key]) h.dots = h.dots.filter((k) => k !== key)
        else h.dots.push(key)
        if (persist()) render()
      })
      grid.appendChild(btn)
    }
    card.appendChild(top); card.appendChild(wd); card.appendChild(grid)
    root.appendChild(card)
  })
}

byId('btn-add').addEventListener('click', () => {
  if (habits.length >= MAX) { showToast('最多 6 个习惯'); return }
  openSheet(null)
})
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('btn-ask-remove').addEventListener('click', () => {
  sheetMode = 'confirm'
  byId('sheet-form').hidden = true
  byId('sheet-confirm').hidden = false
  byId('sheet-title').textContent = '去掉习惯'
})
byId('btn-confirm-no').addEventListener('click', () => {
  const h = habits.find((x) => x.id === editingId)
  openSheet(h || null)
})
byId('btn-confirm-yes').addEventListener('click', () => {
  habits = habits.filter((x) => x.id !== editingId)
  if (!persist()) return
  closeSheet(); showToast('已去掉'); render()
})
byId('btn-save').addEventListener('click', () => {
  const name = (byId('habit-name').value || '').trim()
  if (!name) { showToast('先写下名称'); return }
  if (editingId) {
    const h = habits.find((x) => x.id === editingId)
    if (!h) { showToast('习惯不存在'); closeSheet(); return }
    h.name = name.slice(0, 12)
  } else {
    if (habits.length >= MAX) { showToast('最多 6 个习惯'); return }
    habits.push({ id: uid(), name: name.slice(0, 12), dots: [] })
  }
  if (!persist()) return
  closeSheet(); showToast('已记下'); render()
})

render()
publishListPreview()
