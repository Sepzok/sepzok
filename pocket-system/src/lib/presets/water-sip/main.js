/**
 * 一口水 — Glacier · pocket-water-sip-*
 */
const PREFIX = 'pocket-water-sip-'
const KEYS = { days: PREFIX + 'days', goal: PREFIX + 'goal', seeded: PREFIX + 'seeded' }
const ML = 250

function byId(id) { return document.getElementById(id) }
let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2200)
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
function shiftDay(key, delta) {
  const [y, m, d] = key.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + delta)
  return dayKey(dt)
}

function loadGoal() {
  const n = Number(localStorage.getItem(KEYS.goal))
  return Number.isFinite(n) && n >= 4 && n <= 16 ? n : 8
}
function saveGoal(n) {
  try {
    localStorage.setItem(KEYS.goal, String(n))
    publishListPreview()
    return true
  } catch { showToast('本地保存失败'); return false }
}

/** @type {Record<string, number>} */
let days = loadJSON(KEYS.days, {})
if (!days || typeof days !== 'object') days = {}
let goal = loadGoal()
let viewDay = dayKey(new Date())
let draftGoal = goal

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const today = dayKey(new Date())
  if (days[today] == null) days[shiftDay(today, -1)] = 6
  saveJSON(KEYS.days, days)
  localStorage.setItem(KEYS.seeded, '1')
}

function persist() {
  const ok = saveJSON(KEYS.days, days)
  if (ok) publishListPreview()
  return ok
}
function countOf(key) { return Math.max(0, Number(days[key]) || 0) }

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  const n = countOf(dayKey(new Date()))
  return '今日 ' + n + '/' + goal + ' 杯 · 约 ' + (n * ML) + ' ml'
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

function renderGlasses() {
  const root = byId('glasses')
  root.textContent = ''
  const n = countOf(viewDay)
  const slots = Math.max(goal, n, 8)
  for (let i = 0; i < slots; i++) {
    const el = document.createElement('div')
    el.className = 'glass' + (i < n ? ' is-full' : '') + (i === n && n < goal ? ' is-next' : '')
    el.setAttribute('role', 'listitem')
    el.setAttribute('aria-label', i < n ? '第 ' + (i + 1) + ' 杯已喝' : '空杯')
    root.appendChild(el)
  }
}

function renderWeek() {
  const root = byId('week')
  root.textContent = ''
  const today = dayKey(new Date())
  const labels = ['日', '一', '二', '三', '四', '五', '六']
  for (let i = 6; i >= 0; i--) {
    const key = shiftDay(today, -i)
    const [y, m, d] = key.split('-').map(Number)
    const dt = new Date(y, m - 1, d)
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'week-dot' + (key === viewDay ? ' is-current' : '') + (countOf(key) >= goal ? ' is-met' : '')
    btn.setAttribute('role', 'listitem')
    btn.setAttribute('aria-label', key + ' · ' + countOf(key) + ' 杯')
    btn.innerHTML = '<span>' + labels[dt.getDay()] + '</span><span class="wd-n">' + dt.getDate() + '</span>'
    btn.addEventListener('click', () => { viewDay = key; render() })
    root.appendChild(btn)
  }
}

function render() {
  const n = countOf(viewDay)
  const today = dayKey(new Date())
  byId('today-label').textContent = viewDay === today ? '今天' : viewDay.slice(5).replace('-', ' 月 ') + ' 日'
  byId('count').textContent = String(n)
  byId('goal-label').textContent = ' / ' + goal + ' 杯'
  byId('ml-label').textContent = '约 ' + (n * ML) + ' ml'
  byId('goal-val').textContent = String(draftGoal)
  renderGlasses()
  renderWeek()
}

function openSheet() {
  draftGoal = goal
  byId('goal-val').textContent = String(draftGoal)
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
}
function closeSheet() {
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
}

ensureSeed()
byId('btn-sip').addEventListener('click', () => {
  days[viewDay] = countOf(viewDay) + 1
  if (!persist()) return
  showToast(countOf(viewDay) >= goal ? '今日目标已满' : '记下 +1 杯')
  render()
})
byId('btn-undo').addEventListener('click', () => {
  const n = countOf(viewDay)
  if (!n) { showToast('这一天还是空的'); return }
  days[viewDay] = n - 1
  if (!persist()) return
  showToast('已撤掉一杯')
  render()
})
byId('btn-goal').addEventListener('click', openSheet)
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('goal-minus').addEventListener('click', () => { draftGoal = Math.max(4, draftGoal - 1); byId('goal-val').textContent = String(draftGoal) })
byId('goal-plus').addEventListener('click', () => { draftGoal = Math.min(16, draftGoal + 1); byId('goal-val').textContent = String(draftGoal) })
byId('btn-save-goal').addEventListener('click', () => {
  goal = draftGoal
  if (!saveGoal(goal)) return
  closeSheet(); showToast('目标改为 ' + goal + ' 杯'); render()
})
render()
publishListPreview()
