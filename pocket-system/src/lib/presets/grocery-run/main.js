/**
 * 买菜单 — Wet Market · pocket-grocery-run-*
 */
const PREFIX = 'pocket-grocery-run-'
const KEYS = { items: PREFIX + 'items', seeded: PREFIX + 'seeded' }
const STALLS = [
  { id: 'veg', label: '菜场' },
  { id: 'meat', label: '肉蛋' },
  { id: 'dry', label: '干货' },
  { id: 'home', label: '日用' },
]

function byId(id) { return document.getElementById(id) }
function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7)
}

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

function seedItems() {
  return [
    { id: uid(), cat: 'veg', name: '小白菜', qty: 2, bought: false },
    { id: uid(), cat: 'veg', name: '番茄', qty: 4, bought: false },
    { id: uid(), cat: 'veg', name: '北豆腐', qty: 1, bought: false },
    { id: uid(), cat: 'meat', name: '鸡蛋', qty: 10, bought: false },
    { id: uid(), cat: 'meat', name: '鸡腿', qty: 2, bought: false },
    { id: uid(), cat: 'dry', name: '挂面', qty: 1, bought: false },
    { id: uid(), cat: 'dry', name: '香菇', qty: 1, bought: false },
    { id: uid(), cat: 'home', name: '抽纸', qty: 1, bought: false },
    { id: uid(), cat: 'home', name: '洗洁精', qty: 1, bought: false },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.items, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.items, seedItems())
  localStorage.setItem(KEYS.seeded, '1')
}

function installKeyboardAssist() {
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
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement) || !t.matches('input, textarea')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

/** @type {{ id: string, cat: string, name: string, qty: number, bought: boolean }[]} */
let items = loadJSON(KEYS.items, [])
if (!Array.isArray(items)) items = []
items = items.map((it) => ({
  id: String(it.id || uid()),
  cat: STALLS.some((s) => s.id === it.cat) ? it.cat : 'veg',
  name: String(it.name || '').slice(0, 20),
  qty: Math.min(99, Math.max(1, Number(it.qty) || 1)),
  bought: !!it.bought,
}))

let filter = 'all'
let draftCat = 'veg'
let draftQty = 1
let sheetMode = 'form'

function persist() {
  const ok = saveJSON(KEYS.items, items)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  if (!items.length) return ''
  const left = items.filter((it) => !it.bought)
  if (!left.length) return '清单已买齐 · ' + items.length + ' 项'
  const names = left.slice(0, 2).map((it) => it.name).filter(Boolean)
  let line = '还剩 ' + left.length + ' 项'
  if (names.length) line += ' · ' + names.join('、')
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
function stallLabel(id) { return (STALLS.find((s) => s.id === id) || STALLS[0]).label }

function openSheet(mode) {
  sheetMode = mode
  byId('sheet-form').hidden = mode !== 'form'
  byId('sheet-confirm').hidden = mode !== 'confirm'
  byId('sheet-title').textContent = mode === 'form' ? '加一项' : '清掉已买'
  if (mode === 'form') {
    draftCat = filter === 'all' ? 'veg' : filter
    draftQty = 1
    byId('item-name').value = ''
    renderCatChips()
    byId('qty-val').textContent = '1'
  }
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  if (mode === 'form') window.setTimeout(() => byId('item-name').focus(), 50)
}
function closeSheet() {
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
}

function renderCatChips() {
  const row = byId('cat-row')
  row.textContent = ''
  STALLS.forEach((s) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip' + (draftCat === s.id ? ' is-on' : '')
    b.textContent = s.label
    b.addEventListener('click', () => { draftCat = s.id; renderCatChips() })
    row.appendChild(b)
  })
}

function renderStalls() {
  const row = byId('stall-row')
  row.textContent = ''
  const all = document.createElement('button')
  all.type = 'button'
  all.className = 'chip' + (filter === 'all' ? ' is-on' : '')
  all.textContent = '全部'
  all.addEventListener('click', () => { filter = 'all'; render() })
  row.appendChild(all)
  STALLS.forEach((s) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip' + (filter === s.id ? ' is-on' : '')
    b.textContent = s.label
    b.addEventListener('click', () => { filter = s.id; render() })
    row.appendChild(b)
  })
}

function render() {
  renderStalls()
  const shown = items.filter((it) => filter === 'all' || it.cat === filter)
  const bought = items.filter((it) => it.bought).length
  byId('summary').textContent = items.length + ' 件 · 已买 ' + bought
  byId('serial').textContent = 'NO.' + String(items.length).padStart(3, '0') + String(bought).padStart(3, '0')
  const list = byId('list')
  const empty = byId('empty')
  list.textContent = ''
  if (!shown.length) { list.hidden = true; empty.hidden = false; return }
  list.hidden = false
  empty.hidden = true
  shown.forEach((it) => {
    const li = document.createElement('li')
    li.className = 'row' + (it.bought ? ' is-bought' : '')
    const check = document.createElement('button')
    check.type = 'button'
    check.className = 'check' + (it.bought ? ' is-on' : '')
    check.setAttribute('aria-pressed', it.bought ? 'true' : 'false')
    check.setAttribute('aria-label', (it.bought ? '取消已买 ' : '勾选已买 ') + it.name)
    check.textContent = it.bought ? '买' : ''
    check.addEventListener('click', () => {
      it.bought = !it.bought
      if (persist()) { showToast(it.bought ? '已勾 ' + it.name : '还要买 ' + it.name); render() }
    })
    const name = document.createElement('p')
    name.className = 'name'
    name.textContent = stallLabel(it.cat) + ' · ' + it.name
    const qty = document.createElement('div')
    qty.className = 'qty'
    const minus = document.createElement('button')
    minus.type = 'button'
    minus.className = 'qty-btn'
    minus.setAttribute('aria-label', '减少 ' + it.name)
    minus.textContent = '−'
    minus.addEventListener('click', () => {
      it.qty = Math.max(1, it.qty - 1)
      if (persist()) render()
    })
    const n = document.createElement('span')
    n.className = 'qty-n'
    n.textContent = String(it.qty)
    const plus = document.createElement('button')
    plus.type = 'button'
    plus.className = 'qty-btn'
    plus.setAttribute('aria-label', '增加 ' + it.name)
    plus.textContent = '+'
    plus.addEventListener('click', () => {
      it.qty = Math.min(99, it.qty + 1)
      if (persist()) render()
    })
    qty.appendChild(minus)
    qty.appendChild(n)
    qty.appendChild(plus)
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'del'
    del.textContent = '去掉'
    del.addEventListener('click', () => {
      items = items.filter((x) => x.id !== it.id)
      if (persist()) { showToast('已去掉 ' + it.name); render() }
    })
    li.appendChild(check)
    li.appendChild(name)
    li.appendChild(qty)
    li.appendChild(del)
    list.appendChild(li)
  })
}

byId('btn-add').addEventListener('click', () => openSheet('form'))
byId('btn-clear').addEventListener('click', () => {
  if (!items.some((it) => it.bought)) { showToast('还没有已买的项'); return }
  openSheet('confirm')
})
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('qty-minus').addEventListener('click', () => {
  draftQty = Math.max(1, draftQty - 1)
  byId('qty-val').textContent = String(draftQty)
})
byId('qty-plus').addEventListener('click', () => {
  draftQty = Math.min(99, draftQty + 1)
  byId('qty-val').textContent = String(draftQty)
})
byId('btn-save').addEventListener('click', () => {
  const name = (byId('item-name').value || '').trim()
  if (!name) { showToast('先写名称'); return }
  items.push({ id: uid(), cat: draftCat, name: name.slice(0, 20), qty: draftQty, bought: false })
  if (!persist()) return
  closeSheet()
  showToast('已写上 · ' + name)
  render()
})
byId('btn-confirm-no').addEventListener('click', closeSheet)
byId('btn-confirm-yes').addEventListener('click', () => {
  const n = items.filter((it) => it.bought).length
  items = items.filter((it) => !it.bought)
  if (!persist()) return
  closeSheet()
  showToast('已清掉 ' + n + ' 项')
  render()
})

render()
publishListPreview()
