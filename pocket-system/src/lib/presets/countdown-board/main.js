/**
 * 倒数日 — 日期事件表 + 置顶封面
 * storage: pocket-countdown-board-*
 */
const PREFIX = 'pocket-countdown-board-'
const KEYS = { events: PREFIX + 'events', seeded: PREFIX + 'seeded' }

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

function todayKey() {
  const d = new Date()
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
function parseYmd(y, m, d) {
  const yy = Number(y), mm = Number(m), dd = Number(d)
  if (!yy || yy < 1900 || yy > 2100) return null
  if (!mm || mm < 1 || mm > 12) return null
  const last = new Date(yy, mm, 0).getDate()
  if (!dd || dd < 1 || dd > last) return null
  return yy + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0')
}
function splitYmd(key) {
  const p = String(key || '').split('-')
  return { y: p[0] || '', m: p[1] || '', d: p[2] || '' }
}
function daysBetween(fromKey, toKey) {
  const a = new Date(fromKey + 'T00:00:00')
  const b = new Date(toKey + 'T00:00:00')
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}
function deltaLabel(dateKey) {
  const n = daysBetween(todayKey(), dateKey)
  if (n === 0) return '就是今天'
  if (n > 0) return '还有 ' + n + ' 天'
  return '已过 ' + Math.abs(n) + ' 天'
}
function monthLabel(key) {
  const p = splitYmd(key)
  return Number(p.y) + ' 年 ' + Number(p.m) + ' 月'
}

function seedEvents() {
  return [
    { id: uid(), title: '国庆出发', date: '2026-10-01', pinned: true },
    { id: uid(), title: '春节回家', date: '2026-02-17', pinned: false },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.events, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.events, seedEvents())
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

/** @type {{ id: string, title: string, date: string, pinned: boolean }[]} */
let events = loadJSON(KEYS.events, [])
if (!Array.isArray(events)) events = []
events = events.map((e) => ({
  id: String(e.id || uid()),
  title: String(e.title || '未命名').slice(0, 24),
  date: parseYmd.apply(null, String(e.date || todayKey()).split('-')) || todayKey(),
  pinned: !!e.pinned,
}))

/** @type {string | null} */
let editingId = null
let draftPin = false
let sheetMode = 'form'

function persist() {
  const ok = saveJSON(KEYS.events, events)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  const ev = pinnedEvent() || sorted()[0]
  if (!ev) return ''
  return ev.title + ' · ' + deltaLabel(ev.date)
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

function sorted() {
  const today = todayKey()
  return events.slice().sort((a, b) => {
    const da = daysBetween(today, a.date)
    const db = daysBetween(today, b.date)
    const fa = da >= 0 ? da : 100000 + Math.abs(da)
    const fb = db >= 0 ? db : 100000 + Math.abs(db)
    if (fa !== fb) return fa - fb
    return a.date.localeCompare(b.date)
  })
}
function pinnedEvent() {
  return events.find((e) => e.pinned) || null
}

function setPinToggle() {
  const b = byId('btn-pin-toggle')
  b.classList.toggle('is-on', draftPin)
  b.setAttribute('aria-pressed', draftPin ? 'true' : 'false')
  b.textContent = draftPin ? '已选：置顶为封面' : '置顶为封面'
}

function openSheet(ev) {
  editingId = ev ? ev.id : null
  sheetMode = 'form'
  byId('sheet-form').hidden = false
  byId('sheet-confirm').hidden = true
  byId('sheet-title').textContent = ev ? '改日期' : '加日期'
  byId('btn-save').textContent = ev ? '保存' : '记下'
  byId('ev-title').value = ev ? ev.title : ''
  const parts = splitYmd(ev ? ev.date : todayKey())
  byId('d-y').value = parts.y
  byId('d-m').value = String(Number(parts.m) || '')
  byId('d-d').value = String(Number(parts.d) || '')
  draftPin = ev ? !!ev.pinned : !pinnedEvent()
  setPinToggle()
  byId('btn-ask-remove').hidden = !ev
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  window.setTimeout(() => byId('ev-title').focus(), 50)
}
function closeSheet() {
  editingId = null
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
}

function renderHero(ev) {
  const hero = byId('hero')
  if (!ev) { hero.hidden = true; return }
  hero.hidden = false
  const p = splitYmd(ev.date)
  byId('hero-month').textContent = monthLabel(ev.date)
  byId('hero-num').textContent = String(Number(p.d))
  byId('hero-title').textContent = ev.title
  byId('hero-delta').textContent = deltaLabel(ev.date)
}

function render() {
  const pin = pinnedEvent()
  renderHero(pin)
  const list = sorted().filter((e) => !pin || e.id !== pin.id)
  byId('list-count').textContent = events.length + ' 件'
  const ul = byId('event-list')
  const empty = byId('empty')
  ul.textContent = ''
  if (!events.length) {
    ul.hidden = true; empty.hidden = false
    return
  }
  empty.hidden = true
  if (!list.length) { ul.hidden = true; return }
  ul.hidden = false
  list.forEach((e) => {
    const p = splitYmd(e.date)
    const li = document.createElement('li')
    li.className = 'ev'
    const day = document.createElement('div')
    day.className = 'ev-day'
    day.textContent = String(Number(p.d))
    const mon = document.createElement('span')
    mon.className = 'ev-mon'
    mon.textContent = Number(p.m) + ' 月'
    day.appendChild(mon)
    const mid = document.createElement('div')
    const title = document.createElement('p')
    title.className = 'ev-title'
    title.textContent = e.title
    const delta = document.createElement('p')
    delta.className = 'ev-delta'
    delta.textContent = deltaLabel(e.date)
    mid.appendChild(title); mid.appendChild(delta)
    const actions = document.createElement('div')
    actions.className = 'ev-actions'
    const pinBtn = document.createElement('button')
    pinBtn.type = 'button'
    pinBtn.className = 'ev-btn'
    pinBtn.textContent = '置顶'
    pinBtn.addEventListener('click', () => {
      events.forEach((x) => { x.pinned = x.id === e.id })
      if (persist()) { showToast('已置顶'); render() }
    })
    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'ev-btn'
    edit.textContent = '改'
    edit.addEventListener('click', () => openSheet(e))
    actions.appendChild(pinBtn); actions.appendChild(edit)
    li.appendChild(day); li.appendChild(mid); li.appendChild(actions)
    ul.appendChild(li)
  })
}

byId('btn-add').addEventListener('click', () => openSheet(null))
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('btn-hero-edit').addEventListener('click', () => {
  const ev = pinnedEvent()
  if (ev) openSheet(ev)
})
byId('btn-hero-unpin').addEventListener('click', () => {
  events.forEach((x) => { x.pinned = false })
  if (persist()) { showToast('已取消置顶'); render() }
})
byId('btn-pin-toggle').addEventListener('click', () => { draftPin = !draftPin; setPinToggle() })
byId('btn-ask-remove').addEventListener('click', () => {
  sheetMode = 'confirm'
  byId('sheet-form').hidden = true
  byId('sheet-confirm').hidden = false
  byId('sheet-title').textContent = '删掉这一天'
})
byId('btn-confirm-no').addEventListener('click', () => {
  const ev = events.find((x) => x.id === editingId)
  openSheet(ev || null)
})
byId('btn-confirm-yes').addEventListener('click', () => {
  events = events.filter((x) => x.id !== editingId)
  if (!persist()) return
  closeSheet(); showToast('已删掉'); render()
})
byId('btn-save').addEventListener('click', () => {
  const title = (byId('ev-title').value || '').trim()
  if (!title) { showToast('先写下名称'); return }
  const date = parseYmd(byId('d-y').value, byId('d-m').value, byId('d-d').value)
  if (!date) { showToast('日期无效'); return }
  if (draftPin) events.forEach((x) => { x.pinned = false })
  if (editingId) {
    const ev = events.find((x) => x.id === editingId)
    if (!ev) { showToast('条目不存在'); closeSheet(); return }
    ev.title = title.slice(0, 24)
    ev.date = date
    ev.pinned = draftPin
  } else {
    events.push({ id: uid(), title: title.slice(0, 24), date, pinned: draftPin })
  }
  if (!persist()) return
  closeSheet(); showToast('已记下'); render()
})

render()
publishListPreview()
