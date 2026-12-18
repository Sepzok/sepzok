/**
 * 送礼备忘 — 人 / 场合 / 日子 / 想法 / 预算 / 已送
 * storage: pocket-gift-notes-*
 */
const PREFIX = 'pocket-gift-notes-'
const KEYS = { notes: PREFIX + 'notes', seeded: PREFIX + 'seeded' }

function byId(id) { return document.getElementById(id) }
function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7)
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
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
function parseDay(key) {
  const [y, m, d] = String(key || '').split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}
function shiftDay(key, delta) {
  const d = parseDay(key)
  if (!d) return dayKey(new Date())
  d.setDate(d.getDate() + delta)
  return dayKey(d)
}
function formatDay(key) {
  const d = parseDay(key)
  if (!d) return '—'
  return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'
}
function parseBudget(raw) {
  const t = String(raw || '').trim().replace(/,/g, '')
  if (!t) return 0
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0) return null
  return Math.round(n * 100) / 100
}

function seedNotes() {
  const today = dayKey(new Date())
  return [
    {
      id: uid(),
      person: '妈妈',
      occasion: '生日',
      date: shiftDay(today, 12),
      idea: '一条深色丝巾',
      budget: 200,
      done: false,
    },
    {
      id: uid(),
      person: '同事阿凯',
      occasion: '入职满月',
      date: shiftDay(today, -6),
      idea: '一袋咖啡豆',
      budget: 80,
      done: true,
    },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.notes, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.notes, seedNotes())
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
    if (!(t instanceof HTMLElement) || !t.matches('input, textarea')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

/** @type {{ id: string, person: string, occasion: string, date: string, idea: string, budget: number, done: boolean }[]} */
let notes = loadJSON(KEYS.notes, [])
if (!Array.isArray(notes)) notes = []
notes = notes.map((n) => ({
  id: String(n.id || uid()),
  person: String(n.person || ''),
  occasion: String(n.occasion || ''),
  date: parseDay(n.date) ? String(n.date) : dayKey(new Date()),
  idea: String(n.idea || ''),
  budget: Math.max(0, Number(n.budget) || 0),
  done: !!n.done,
}))

let view = 'upcoming'
/** @type {string | null} */
let editingId = null
/** @type {string | null} */
let pendingDelete = null

function persist() {
  const ok = saveJSON(KEYS.notes, notes)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  const today = dayKey(new Date())
  const upcoming = notes.filter((n) => !n.done && n.date >= today)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
  const n = upcoming[0]
  if (!n) return notes.length ? '没有即将的送礼' : ''
  const d = parseDay(n.date)
  const t = parseDay(today)
  const days = d && t ? Math.round((d - t) / 86400000) : 0
  const when = days === 0 ? '就是今天' : '还有 ' + days + ' 天'
  const idea = String(n.idea || '').trim()
  return idea ? n.person + ' · ' + when + ' · ' + idea : n.person + ' · ' + when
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

function isUpcoming(n) {
  const today = dayKey(new Date())
  return !n.done && n.date >= today
}

function openSheet(note) {
  editingId = note ? note.id : null
  byId('sheet-title').textContent = note ? '改这一笔' : '记一笔'
  byId('btn-save').textContent = note ? '保存修改' : '封进纸条'
  byId('person').value = note ? note.person : ''
  byId('occasion').value = note ? note.occasion : ''
  byId('gift-date').value = note ? note.date : dayKey(new Date())
  byId('idea').value = note ? note.idea : ''
  byId('budget').value = note ? String(note.budget) : ''
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  byId('confirm').hidden = true
  document.body.classList.add('modal-open')
  window.setTimeout(() => byId('person').focus(), 50)
}
function closeSheet() {
  editingId = null
  pendingDelete = null
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  byId('confirm').hidden = true
  document.body.classList.remove('modal-open')
}
function openConfirm(id) {
  pendingDelete = id
  const n = notes.find((x) => x.id === id)
  byId('confirm-lead').textContent = n ? '将撕掉给「' + n.person + '」的纸条。删除后不能恢复。' : '删除后不能恢复。'
  byId('scrim').hidden = false
  byId('confirm').hidden = false
  byId('sheet').hidden = true
  document.body.classList.add('modal-open')
}

function setView(next) {
  view = next
  document.querySelectorAll('.seg-btn').forEach((b) => {
    b.classList.toggle('is-active', b.getAttribute('data-view') === next)
  })
  render()
}

function render() {
  const list = notes.filter((n) => (view === 'upcoming' ? isUpcoming(n) : !isUpcoming(n)))
    .slice()
    .sort((a, b) => (view === 'upcoming' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)))
  byId('count').textContent = list.length + ' 笔 · ' + (view === 'upcoming' ? '即将' : '已过')
  const ul = byId('list')
  const empty = byId('empty')
  ul.textContent = ''
  if (!list.length) {
    ul.hidden = true
    empty.hidden = false
    return
  }
  ul.hidden = false
  empty.hidden = true
  list.forEach((n) => {
    const li = document.createElement('li')
    li.className = 'tag' + (n.done ? ' is-done' : '')
    const top = document.createElement('div')
    top.className = 'tag-top'
    const person = document.createElement('h2')
    person.className = 'tag-person'
    person.textContent = n.person
    const seal = document.createElement('span')
    seal.className = 'seal' + (n.done ? '' : ' is-wait')
    seal.textContent = n.done ? '已送' : '待送'
    top.appendChild(person)
    top.appendChild(seal)
    const occ = document.createElement('p')
    occ.className = 'tag-occ'
    occ.textContent = n.occasion
    const meta = document.createElement('p')
    meta.className = 'tag-meta'
    meta.textContent = formatDay(n.date) + ' · 预算 ' + n.budget.toFixed(0) + ' 元'
    const idea = document.createElement('p')
    idea.className = 'tag-idea'
    idea.textContent = n.idea || '还没想好送什么'
    const actions = document.createElement('div')
    actions.className = 'tag-actions'
    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'btn btn-primary btn-sm'
    toggle.textContent = n.done ? '标成未送' : '标成已送'
    toggle.addEventListener('click', () => {
      n.done = !n.done
      if (persist()) { showToast(n.done ? '已盖章：已送' : '已改回待送'); render() }
    })
    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'btn btn-ghost btn-sm'
    edit.textContent = '改'
    edit.addEventListener('click', () => openSheet(n))
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn btn-quiet btn-sm'
    del.textContent = '撕掉'
    del.addEventListener('click', () => openConfirm(n.id))
    actions.appendChild(toggle)
    actions.appendChild(edit)
    actions.appendChild(del)
    li.appendChild(top)
    li.appendChild(occ)
    li.appendChild(meta)
    li.appendChild(idea)
    li.appendChild(actions)
    ul.appendChild(li)
  })
}

document.querySelectorAll('.seg-btn').forEach((b) => {
  b.addEventListener('click', () => setView(b.getAttribute('data-view')))
})
byId('btn-add').addEventListener('click', () => openSheet(null))
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('btn-save').addEventListener('click', () => {
  const person = (byId('person').value || '').trim()
  const occasion = (byId('occasion').value || '').trim()
  const date = byId('gift-date').value
  const idea = (byId('idea').value || '').trim()
  const budget = parseBudget(byId('budget').value)
  if (!person) { showToast('先写下送给谁', 'error'); return }
  if (!occasion) { showToast('先写下场合', 'error'); return }
  if (!parseDay(date)) { showToast('日期不对', 'error'); return }
  if (budget == null) { showToast('预算数字不对', 'error'); return }
  const wasEdit = !!editingId
  if (editingId) {
    const target = notes.find((x) => x.id === editingId)
    if (!target) { showToast('这一笔不在了', 'error'); closeSheet(); return }
    target.person = person
    target.occasion = occasion
    target.date = date
    target.idea = idea
    target.budget = budget
  } else {
    notes.push({ id: uid(), person, occasion, date, idea, budget, done: false })
  }
  if (!persist()) return
  closeSheet()
  showToast(wasEdit ? '已保存' : '已封进纸条')
  render()
})
byId('btn-confirm-no').addEventListener('click', closeSheet)
byId('btn-confirm-yes').addEventListener('click', () => {
  if (!pendingDelete) { closeSheet(); return }
  notes = notes.filter((x) => x.id !== pendingDelete)
  pendingDelete = null
  if (!persist()) return
  closeSheet()
  showToast('已撕掉')
  render()
})

render()
publishListPreview()
