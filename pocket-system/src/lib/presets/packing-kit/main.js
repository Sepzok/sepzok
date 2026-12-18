/**
 * 出行匣 — 行程 + 三袋清单 + 模板套用
 * storage: pocket-packing-kit-*
 */
const PREFIX = 'pocket-packing-kit-'
const KEYS = { trips: PREFIX + 'trips', current: PREFIX + 'current', seeded: PREFIX + 'seeded' }
const BAGS = [
  { id: 'carry', label: '随身' },
  { id: 'check', label: '托运' },
  { id: 'wash', label: '洗漱' },
]
const TEMPLATES = {
  weekend: [
    { bag: 'carry', text: '身份证' },
    { bag: 'carry', text: '手机充电器' },
    { bag: 'carry', text: '钥匙' },
    { bag: 'check', text: '换洗衣物' },
    { bag: 'wash', text: '牙刷牙膏' },
    { bag: 'wash', text: '毛巾' },
  ],
  biz: [
    { bag: 'carry', text: '电脑' },
    { bag: 'carry', text: '充电器' },
    { bag: 'carry', text: '工牌' },
    { bag: 'check', text: '衬衫两件' },
    { bag: 'check', text: '皮鞋' },
    { bag: 'wash', text: '洗漱包' },
    { bag: 'wash', text: '剃须刀' },
  ],
}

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

function seedTrips() {
  return [{
    id: uid(),
    name: '周末回乡',
    items: [
      { id: uid(), bag: 'carry', text: '身份证', done: true },
      { id: uid(), bag: 'carry', text: '充电宝', done: false },
      { id: uid(), bag: 'check', text: '外套', done: false },
      { id: uid(), bag: 'wash', text: '洗面奶', done: false },
    ],
  }]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.trips, null)
  if (!Array.isArray(existing) || !existing.length) {
    const seeded = seedTrips()
    saveJSON(KEYS.trips, seeded)
    localStorage.setItem(KEYS.current, seeded[0].id)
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
    if (!(t instanceof HTMLElement) || !t.matches('textarea, input')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

/** @type {{ id: string, name: string, items: { id: string, bag: string, text: string, done: boolean }[] }[]} */
let trips = loadJSON(KEYS.trips, [])
if (!Array.isArray(trips)) trips = []
trips = trips.map((t) => ({
  id: String(t.id || uid()),
  name: String(t.name || '行程').slice(0, 20),
  items: Array.isArray(t.items) ? t.items.map((it) => ({
    id: String(it.id || uid()),
    bag: BAGS.some((b) => b.id === it.bag) ? it.bag : 'carry',
    text: String(it.text || ''),
    done: !!it.done,
  })) : [],
}))

let currentId = localStorage.getItem(KEYS.current) || (trips[0] && trips[0].id) || ''
if (currentId && !trips.some((t) => t.id === currentId)) currentId = trips[0] ? trips[0].id : ''

let sheetKind = 'trip'
let draftBag = 'carry'
let pendingConfirm = ''

function persist() {
  const ok = saveJSON(KEYS.trips, trips)
  if (ok) {
    try { localStorage.setItem(KEYS.current, currentId) }
    catch { showToast('本地保存失败，空间可能已满'); return false }
    publishListPreview()
  }
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  const trip = currentTrip()
  if (!trip) return ''
  const total = trip.items.length
  const done = trip.items.filter((it) => it.done).length
  return trip.name + ' · ' + done + '/' + total + ' 已勾选'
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
function currentTrip() { return trips.find((t) => t.id === currentId) || null }

function openSheet(kind) {
  sheetKind = kind
  pendingConfirm = ''
  byId('sheet-form').hidden = false
  byId('sheet-confirm').hidden = true
  const isTrip = kind === 'trip'
  byId('sheet-title').textContent = isTrip ? '新行程' : '加一件'
  byId('sheet-input').value = ''
  byId('sheet-input').placeholder = isTrip ? '例如 周末回乡' : '例如 充电器'
  byId('bag-label').hidden = isTrip
  byId('bag-row').hidden = isTrip
  if (!isTrip) {
    draftBag = 'carry'
    renderBagChips()
  }
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  window.setTimeout(() => byId('sheet-input').focus(), 50)
}
function openConfirm(kind) {
  pendingConfirm = kind
  byId('sheet-form').hidden = true
  byId('sheet-confirm').hidden = false
  byId('sheet-title').textContent = kind === 'trip' ? '去掉行程' : '确认'
  byId('confirm-lead').textContent = kind === 'trip' ? '去掉这个行程？清单一并清除。' : '确认？'
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
}
function closeSheet() {
  pendingConfirm = ''
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
}

function renderBagChips() {
  const row = byId('bag-row')
  row.textContent = ''
  BAGS.forEach((b) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'chip' + (draftBag === b.id ? ' is-on' : '')
    btn.textContent = b.label
    btn.addEventListener('click', () => { draftBag = b.id; renderBagChips() })
    row.appendChild(btn)
  })
}

function applyTemplate(key, label) {
  const trip = currentTrip()
  if (!trip) { showToast('先建一个行程'); return }
  const pack = TEMPLATES[key] || []
  const have = {}
  trip.items.forEach((it) => { have[it.bag + '|' + it.text] = true })
  let added = 0
  pack.forEach((it) => {
    const k = it.bag + '|' + it.text
    if (have[k]) return
    trip.items.push({ id: uid(), bag: it.bag, text: it.text, done: false })
    have[k] = true
    added += 1
  })
  if (!persist()) return
  showToast(added ? '已套用「' + label + '」' : '模板里的东西都已在清单中')
  render()
}

function render() {
  const trip = currentTrip()
  byId('trip-label').textContent = trip ? trip.name : '还没有行程'
  byId('btn-del-trip').hidden = !trip
  const row = byId('trip-row')
  row.textContent = ''
  trips.forEach((t) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip' + (t.id === currentId ? ' is-on' : '')
    b.textContent = t.name
    b.addEventListener('click', () => { currentId = t.id; persist(); render() })
    row.appendChild(b)
  })
  const bagsRoot = byId('bags-root')
  const empty = byId('empty')
  bagsRoot.textContent = ''
  if (!trip) { empty.hidden = false; return }
  empty.hidden = true
  BAGS.forEach((bag) => {
    const items = trip.items.filter((it) => it.bag === bag.id)
    const done = items.filter((it) => it.done).length
    const sec = document.createElement('section')
    sec.className = 'bag'
    const head = document.createElement('div')
    head.className = 'bag-head'
    const name = document.createElement('h2')
    name.className = 'bag-name'
    name.textContent = bag.label
    const count = document.createElement('p')
    count.className = 'bag-count'
    count.textContent = done + '/' + items.length
    head.appendChild(name); head.appendChild(count)
    sec.appendChild(head)
    items.forEach((it) => {
      const rowEl = document.createElement('div')
      rowEl.className = 'item' + (it.done ? ' is-done' : '')
      const check = document.createElement('button')
      check.type = 'button'
      check.className = 'item-check' + (it.done ? ' is-on' : '')
      check.textContent = it.done ? '已' : ''
      check.setAttribute('aria-pressed', it.done ? 'true' : 'false')
      check.setAttribute('aria-label', (it.done ? '取消勾选 ' : '勾选 ') + it.text)
      check.addEventListener('click', () => {
        it.done = !it.done
        if (persist()) render()
      })
      const text = document.createElement('span')
      text.className = 'item-text'
      text.textContent = it.text
      const del = document.createElement('button')
      del.type = 'button'
      del.className = 'item-del'
      del.textContent = '删'
      del.addEventListener('click', () => {
        trip.items = trip.items.filter((x) => x.id !== it.id)
        if (persist()) { showToast('已删'); render() }
      })
      rowEl.appendChild(check); rowEl.appendChild(text); rowEl.appendChild(del)
      sec.appendChild(rowEl)
    })
    const add = document.createElement('button')
    add.type = 'button'
    add.className = 'bag-add'
    add.textContent = '往' + bag.label + '加一件'
    add.addEventListener('click', () => {
      draftBag = bag.id
      openSheet('item')
    })
    sec.appendChild(add)
    bagsRoot.appendChild(sec)
  })
}

byId('btn-add-trip').addEventListener('click', () => openSheet('trip'))
byId('btn-del-trip').addEventListener('click', () => openConfirm('trip'))
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('btn-tpl-weekend').addEventListener('click', () => applyTemplate('weekend', '周末短途'))
byId('btn-tpl-biz').addEventListener('click', () => applyTemplate('biz', '出差两夜'))
byId('btn-confirm-no').addEventListener('click', closeSheet)
byId('btn-confirm-yes').addEventListener('click', () => {
  if (pendingConfirm !== 'trip') { closeSheet(); return }
  trips = trips.filter((t) => t.id !== currentId)
  currentId = trips[0] ? trips[0].id : ''
  if (!persist()) return
  closeSheet(); showToast('行程已去掉'); render()
})
byId('btn-save').addEventListener('click', () => {
  const name = (byId('sheet-input').value || '').trim()
  if (!name) { showToast('先写下名称'); return }
  if (sheetKind === 'trip') {
    const t = { id: uid(), name: name.slice(0, 20), items: [] }
    trips.push(t)
    currentId = t.id
  } else {
    const trip = currentTrip()
    if (!trip) { showToast('先建一个行程'); return }
    trip.items.push({ id: uid(), bag: draftBag, text: name.slice(0, 20), done: false })
  }
  if (!persist()) return
  closeSheet(); showToast('已记下'); render()
})

render()
publishListPreview()
