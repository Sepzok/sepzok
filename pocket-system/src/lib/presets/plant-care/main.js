/**
 * 绿植日历 — 间隔 / 下次浇水 / 过期高亮
 * storage: pocket-plant-care-*
 */
const PREFIX = 'pocket-plant-care-'
const KEYS = { plants: PREFIX + 'plants', seeded: PREFIX + 'seeded' }
const WEEK = ['日', '一', '二', '三', '四', '五', '六']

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
  return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日'
}
function daysUntil(key) {
  const d = parseDay(key)
  if (!d) return 0
  const today = parseDay(dayKey(new Date()))
  return Math.round((d - today) / 86400000)
}

function seedPlants() {
  const today = dayKey(new Date())
  return [
    { id: uid(), name: '窗边绿萝', interval: 7, last: shiftDay(today, -3) },
    { id: uid(), name: '阳台多肉', interval: 14, last: shiftDay(today, -18) },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.plants, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.plants, seedPlants())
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

/** @type {{ id: string, name: string, interval: number, last: string }[]} */
let plants = loadJSON(KEYS.plants, [])
if (!Array.isArray(plants)) plants = []
plants = plants.map((p) => ({
  id: String(p.id || uid()),
  name: String(p.name || '未命名'),
  interval: Math.max(1, Math.min(90, Number(p.interval) || 7)),
  last: parseDay(p.last) ? String(p.last) : dayKey(new Date()),
}))

let intervalDraft = 7
/** @type {string | null} */
let editingId = null
/** @type {string | null} */
let pendingDelete = null

function persist() {
  const ok = saveJSON(KEYS.plants, plants)
  if (ok) publishListPreview()
  return ok
}
function nextWater(p) { return shiftDay(p.last, p.interval) }

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  if (!plants.length) return ''
  let soonest = plants[0]
  let soonestDays = daysUntil(nextWater(soonest))
  plants.forEach((p) => {
    const d = daysUntil(nextWater(p))
    if (d < soonestDays) { soonest = p; soonestDays = d }
  })
  let when
  if (soonestDays === 0) when = '今天浇'
  else if (soonestDays < 0) when = '过期 ' + Math.abs(soonestDays) + ' 天'
  else when = '还有 ' + soonestDays + ' 天'
  return soonest.name + ' · ' + when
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

function renderToday() {
  const d = new Date()
  byId('today-dow').textContent = '周' + WEEK[d.getDay()]
  byId('today-num').textContent = String(d.getDate())
  byId('today-mon').textContent = d.getMonth() + 1 + ' 月'
}

function openSheet(plant) {
  editingId = plant ? plant.id : null
  intervalDraft = plant ? plant.interval : 7
  byId('sheet-title').textContent = plant ? '改这一盆' : '记一盆'
  byId('btn-save').textContent = plant ? '保存修改' : '放入花盆'
  byId('plant-name').value = plant ? plant.name : ''
  byId('last-water').value = plant ? plant.last : dayKey(new Date())
  byId('int-val').textContent = String(intervalDraft)
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  window.setTimeout(() => byId('plant-name').focus(), 50)
}
function closeSheet() {
  editingId = null
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  byId('confirm').hidden = true
  document.body.classList.remove('modal-open')
}

function openConfirm(id) {
  pendingDelete = id
  const p = plants.find((x) => x.id === id)
  byId('confirm-lead').textContent = p ? '将移走「' + p.name + '」。删除后不能恢复。' : '删除后不能恢复。'
  byId('scrim').hidden = false
  byId('confirm').hidden = false
  byId('sheet').hidden = true
  document.body.classList.add('modal-open')
}

function render() {
  renderToday()
  byId('count').textContent = plants.length + ' 盆'
  const ul = byId('list')
  const empty = byId('empty')
  ul.textContent = ''
  if (!plants.length) {
    ul.hidden = true
    empty.hidden = false
    return
  }
  ul.hidden = false
  empty.hidden = true
  const ranked = plants.slice().sort((a, b) => daysUntil(nextWater(a)) - daysUntil(nextWater(b)))
  ranked.forEach((p) => {
    const next = nextWater(p)
    const due = daysUntil(next)
    const overdue = due < 0
    const li = document.createElement('li')
    li.className = 'pot' + (overdue ? ' is-overdue' : '')
    const top = document.createElement('div')
    top.className = 'pot-top'
    const name = document.createElement('h2')
    name.className = 'pot-name'
    name.textContent = p.name
    const badge = document.createElement('span')
    badge.className = 'badge' + (overdue ? ' is-overdue' : '')
    badge.textContent = overdue ? '过期 ' + Math.abs(due) + ' 天' : (due === 0 ? '今天浇' : due + ' 天后')
    top.appendChild(name)
    top.appendChild(badge)
    const meta = document.createElement('p')
    meta.className = 'pot-meta'
    meta.textContent = '间隔 ' + p.interval + ' 天 · 上次 ' + formatDay(p.last)
    const nx = document.createElement('p')
    nx.className = 'pot-next'
    nx.textContent = '下次 ' + formatDay(next)
    const actions = document.createElement('div')
    actions.className = 'pot-actions'
    const water = document.createElement('button')
    water.type = 'button'
    water.className = 'btn btn-primary'
    water.textContent = '今天浇过'
    water.addEventListener('click', () => {
      p.last = dayKey(new Date())
      if (persist()) { showToast('已记成今天浇过'); render() }
    })
    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'btn btn-ghost btn-sm'
    edit.textContent = '改'
    edit.addEventListener('click', () => openSheet(p))
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn btn-quiet btn-sm'
    del.textContent = '移走'
    del.addEventListener('click', () => openConfirm(p.id))
    actions.appendChild(water)
    actions.appendChild(edit)
    actions.appendChild(del)
    li.appendChild(top)
    li.appendChild(meta)
    li.appendChild(nx)
    li.appendChild(actions)
    ul.appendChild(li)
  })
}

byId('btn-add').addEventListener('click', () => openSheet(null))
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('int-minus').addEventListener('click', () => {
  intervalDraft = Math.max(1, intervalDraft - 1)
  byId('int-val').textContent = String(intervalDraft)
})
byId('int-plus').addEventListener('click', () => {
  intervalDraft = Math.min(90, intervalDraft + 1)
  byId('int-val').textContent = String(intervalDraft)
})
byId('btn-save').addEventListener('click', () => {
  const name = (byId('plant-name').value || '').trim()
  if (!name) { showToast('先写下名字', 'error'); return }
  const last = byId('last-water').value
  if (!parseDay(last)) { showToast('日期不对', 'error'); return }
  const wasEdit = !!editingId
  if (editingId) {
    const target = plants.find((x) => x.id === editingId)
    if (!target) { showToast('这一盆不在了', 'error'); closeSheet(); return }
    target.name = name
    target.interval = intervalDraft
    target.last = last
  } else {
    plants.push({ id: uid(), name, interval: intervalDraft, last })
  }
  if (!persist()) return
  closeSheet()
  showToast(wasEdit ? '已保存' : '已放入花盆')
  render()
})
byId('btn-confirm-no').addEventListener('click', closeSheet)
byId('btn-confirm-yes').addEventListener('click', () => {
  if (!pendingDelete) { closeSheet(); return }
  plants = plants.filter((x) => x.id !== pendingDelete)
  pendingDelete = null
  if (!persist()) return
  closeSheet()
  showToast('已移走')
  render()
})

render()
publishListPreview()
