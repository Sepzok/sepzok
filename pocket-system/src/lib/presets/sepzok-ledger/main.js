/**
 * 记账 — 翻月流水、改账、补记、分类、导出
 * storage: sepzok-ledger-*
 */
const PREFIX = 'sepzok-ledger-'
const KEYS = { rows: PREFIX + 'rows', seeded: PREFIX + 'seeded', meta: PREFIX + 'meta' }
const DEFAULT_CATS = ['餐食', '交通', '日用', '娱乐', '工资', '其他']
const MAX_CATS = 16
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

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
function monthKeyFromParts(y, m) {
  return y + '-' + String(m).padStart(2, '0')
}
function parseDay(raw) {
  const t = String(raw || '').trim()
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t) || /^(\d{4})(\d{2})(\d{2})$/.exec(t)
  if (!m) return null
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3])
  const dt = new Date(y, mo - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null
  return dayKey(dt)
}
function shiftDay(key, delta) {
  const p = parseDay(key)
  if (!p) return dayKey(new Date())
  const [y, m, d] = p.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + delta))
}
function money(n) {
  const v = Number(n)
  if (!isFinite(v)) return '0.00'
  return (Math.round(v * 100) / 100).toFixed(2)
}
function parseAmount(raw) {
  const t = String(raw || '').trim().replace(/,/g, '')
  if (!t) return null
  const n = Number(t)
  if (!isFinite(n) || n <= 0) return null
  return Math.round(n * 100) / 100
}

function seedRows() {
  const today = dayKey(new Date())
  const y = new Date(); y.setDate(y.getDate() - 1)
  return [
    { id: uid(), type: 'out', amount: 28, cat: '餐食', note: '午饭面', day: today, at: Date.now() - 3600000 },
    { id: uid(), type: 'in', amount: 200, cat: '工资', note: '稿费', day: today, at: Date.now() - 7200000 },
    { id: uid(), type: 'out', amount: 6, cat: '交通', note: '地铁', day: dayKey(y), at: Date.now() - 86400000 },
  ]
}

function normalizeCats(list) {
  const out = []
  ;(Array.isArray(list) ? list : []).forEach((c) => {
    const name = String(c || '').trim().slice(0, 8)
    if (name && out.indexOf(name) < 0) out.push(name)
  })
  return out.length ? out : DEFAULT_CATS.slice()
}

function loadMeta() {
  const raw = loadJSON(KEYS.meta, null)
  if (raw && Array.isArray(raw.cats) && raw.cats.length) {
    return { cats: normalizeCats(raw.cats) }
  }
  return { cats: DEFAULT_CATS.slice() }
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.rows, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.rows, seedRows())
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

/** @type {{ id: string, type: 'in'|'out', amount: number, cat: string, note: string, day: string, at: number }[]} */
let rows = loadJSON(KEYS.rows, [])
if (!Array.isArray(rows)) rows = []
rows = rows.map((r) => ({
  id: String(r.id || uid()),
  type: r.type === 'in' ? 'in' : 'out',
  amount: Number(r.amount) || 0,
  cat: String(r.cat || '').trim() || '其他',
  note: String(r.note || ''),
  day: parseDay(r.day) || dayKey(new Date()),
  at: Number(r.at) || Date.now(),
}))

let meta = loadMeta()
if (!loadJSON(KEYS.meta, null)) saveJSON(KEYS.meta, meta)

function visibleCats() {
  const extra = []
  rows.forEach((r) => {
    if (r.cat && meta.cats.indexOf(r.cat) < 0 && extra.indexOf(r.cat) < 0) extra.push(r.cat)
  })
  return meta.cats.concat(extra)
}

const now0 = new Date()
let viewY = now0.getFullYear()
let viewM = now0.getMonth() + 1
let filterCat = ''
let draftType = 'out'
let draftCat = '餐食'
let draftDayMode = 'today'
let editingId = ''
let sheetMode = 'form'

function persistRows() {
  const ok = saveJSON(KEYS.rows, rows)
  if (ok) publishListPreview()
  return ok
}
function persistMeta() { return saveJSON(KEYS.meta, meta) }

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}

function latestRow() {
  if (!rows.length) return null
  return rows.reduce((best, r) => (r.at > best.at ? r : best), rows[0])
}

function formatListPreview(row) {
  const sign = row.type === 'in' ? '+' : '-'
  const note = String(row.note || '').trim()
  const parts = [row.cat, sign + money(row.amount)]
  if (note) parts.push(note)
  return parts.join(' · ')
}

function publishListPreview() {
  if (!hasListPreview()) return
  const row = latestRow()
  if (!row) {
    sepzok.listPreview.clear().catch(function () {})
    return
  }
  sepzok.listPreview.set({ text: formatListPreview(row), at: row.at }).catch(function () {})
}

function todayKey() { return dayKey(new Date()) }
function yesterdayKey() { return shiftDay(todayKey(), -1) }

function resolveDraftDay() {
  if (draftDayMode === 'today') return todayKey()
  if (draftDayMode === 'yesterday') return yesterdayKey()
  return parseDay(byId('day-custom').value)
}

function openSheet(mode, row) {
  sheetMode = mode
  editingId = row ? row.id : ''
  byId('sheet-form').hidden = mode !== 'form'
  byId('sheet-confirm').hidden = mode !== 'confirm'
  byId('sheet-cats').hidden = mode !== 'cats'
  if (mode === 'confirm') {
    byId('sheet-title').textContent = '清空本月'
    byId('confirm-lead').textContent =
      '清空 ' + viewY + ' 年 ' + viewM + ' 月 的全部账目？此操作无法撤销。'
  }
  else if (mode === 'cats') byId('sheet-title').textContent = '分类'
  else byId('sheet-title').textContent = row ? '改一笔' : '记一笔'
  if (mode === 'form') {
    draftType = row ? row.type : 'out'
    draftCat = row ? row.cat : (filterCat && meta.cats.indexOf(filterCat) >= 0 ? filterCat : (meta.cats[0] || '其他'))
    const today = todayKey()
    const yest = yesterdayKey()
    if (row) {
      if (row.day === today) draftDayMode = 'today'
      else if (row.day === yest) draftDayMode = 'yesterday'
      else draftDayMode = 'earlier'
      byId('day-custom').value = row.day
      byId('amount').value = money(row.amount)
      byId('note').value = row.note
    } else {
      draftDayMode = 'today'
      byId('day-custom').value = monthKeyFromParts(viewY, viewM) + '-01'
      byId('amount').value = ''
      byId('note').value = ''
    }
    byId('btn-save').textContent = row ? '保存' : '入账'
    byId('btn-form-del').hidden = !row
    renderTypeChips()
    renderCatChips()
    renderDayChips()
  }
  if (mode === 'cats') {
    byId('cat-new').value = ''
    renderCatAdmin()
  }
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  if (mode === 'form') window.setTimeout(() => byId('amount').focus(), 50)
}
function closeSheet() {
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
  editingId = ''
}

function renderChipRow(el, items, current, onPick) {
  el.textContent = ''
  items.forEach((item) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip' + (current === item.id ? ' is-on' : '')
    b.textContent = item.label
    b.addEventListener('click', () => onPick(item.id))
    el.appendChild(b)
  })
}

function renderTypeChips() {
  renderChipRow(byId('type-row'), [
    { id: 'out', label: '支出' },
    { id: 'in', label: '收入' },
  ], draftType, (id) => { draftType = id; renderTypeChips() })
}
function renderCatChips() {
  const cats = meta.cats.slice()
  if (draftCat && cats.indexOf(draftCat) < 0) cats.push(draftCat)
  renderChipRow(
    byId('cat-row'),
    cats.map((c) => ({ id: c, label: c })),
    draftCat,
    (id) => { draftCat = id; renderCatChips() },
  )
}
function renderDayChips() {
  renderChipRow(byId('day-row'), [
    { id: 'today', label: '今天' },
    { id: 'yesterday', label: '昨天' },
    { id: 'earlier', label: '更早' },
  ], draftDayMode, (id) => {
    draftDayMode = id
    if (id === 'earlier' && !parseDay(byId('day-custom').value)) {
      byId('day-custom').value = monthKeyFromParts(viewY, viewM) + '-01'
    }
    renderDayChips()
  })
  byId('day-custom-wrap').hidden = draftDayMode !== 'earlier'
}

function renderFilter() {
  const cats = visibleCats()
  renderChipRow(
    byId('filter-row'),
    [{ id: '', label: '全部' }].concat(cats.map((c) => ({ id: c, label: c }))),
    filterCat,
    (id) => { filterCat = id; render() },
  )
}

function renderCatAdmin() {
  const ul = byId('cat-admin')
  ul.textContent = ''
  meta.cats.forEach((c) => {
    const li = document.createElement('li')
    li.className = 'cat-admin-row'
    const name = document.createElement('input')
    name.className = 'field field-inline'
    name.type = 'text'
    name.maxLength = 8
    name.value = c
    name.setAttribute('aria-label', '分类名')
    const save = document.createElement('button')
    save.type = 'button'
    save.className = 'btn btn-ghost btn-sm'
    save.textContent = '改'
    save.addEventListener('click', () => renameCat(c, name.value))
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn btn-ghost btn-sm'
    del.textContent = '删'
    del.addEventListener('click', () => removeCat(c))
    li.appendChild(name); li.appendChild(save); li.appendChild(del)
    ul.appendChild(li)
  })
}

function renameCat(from, raw) {
  const to = String(raw || '').trim().slice(0, 8)
  if (!to) { showToast('分类名不能空'); return }
  if (to === from) return
  if (meta.cats.indexOf(to) >= 0) { showToast('已有这个分类'); return }
  const prevCats = meta.cats.slice()
  const prevRows = rows
  const prevFilter = filterCat
  const prevDraft = draftCat
  meta.cats = meta.cats.map((c) => (c === from ? to : c))
  rows = rows.map((r) => (r.cat === from ? { ...r, cat: to } : r))
  if (filterCat === from) filterCat = to
  if (draftCat === from) draftCat = to
  if (!persistRows()) {
    meta.cats = prevCats
    rows = prevRows
    filterCat = prevFilter
    draftCat = prevDraft
    return
  }
  if (!persistMeta()) {
    meta.cats = prevCats
    rows = prevRows
    filterCat = prevFilter
    draftCat = prevDraft
    persistRows()
    return
  }
  showToast('已改分类'); renderCatAdmin(); render()
}

function removeCat(name) {
  if (meta.cats.length <= 1) { showToast('至少留一个分类'); return }
  if (rows.some((r) => r.cat === name)) { showToast('还有流水，先改分类再删'); return }
  meta.cats = meta.cats.filter((c) => c !== name)
  if (filterCat === name) filterCat = ''
  if (draftCat === name) draftCat = meta.cats[0] || ''
  if (!persistMeta()) return
  showToast('已删分类'); renderCatAdmin(); render()
}

function addCat() {
  const name = String(byId('cat-new').value || '').trim().slice(0, 8)
  if (!name) { showToast('请填写分类名'); return }
  if (meta.cats.indexOf(name) >= 0) { showToast('已有这个分类'); return }
  if (meta.cats.length >= MAX_CATS) { showToast('分类最多 ' + MAX_CATS + ' 个'); return }
  meta.cats.push(name)
  if (!persistMeta()) return
  byId('cat-new').value = ''
  showToast('已添加'); renderCatAdmin(); render()
}

function monthRows() {
  const mk = monthKeyFromParts(viewY, viewM)
  return rows.filter((r) => r.day.slice(0, 7) === mk && (!filterCat || r.cat === filterCat))
}

function formatMonthText() {
  const mk = monthKeyFromParts(viewY, viewM)
  const list = rows.filter((r) => r.day.slice(0, 7) === mk).slice().sort((a, b) => {
    if (a.day !== b.day) return a.day < b.day ? 1 : -1
    return b.at - a.at
  })
  let inn = 0; let out = 0
  list.forEach((r) => { if (r.type === 'in') inn += r.amount; else out += r.amount })
  const lines = [
    '记账 ' + viewY + '年' + viewM + '月',
    '入 ' + money(inn) + '  出 ' + money(out) + '  结余 ' + money(inn - out),
    '',
  ]
  let last = ''
  list.forEach((r) => {
    if (r.day !== last) {
      last = r.day
      const [, , d] = r.day.split('-')
      lines.push(Number(d) + ' 日')
    }
    const sign = r.type === 'in' ? '+' : '−'
    lines.push(sign + money(r.amount) + '  ' + r.cat + (r.note ? '  ' + r.note : ''))
  })
  if (!list.length) lines.push('（无）')
  return lines.join('\n')
}

async function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text)
    return true
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.left = '-9999px'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(ta)
  return ok
}

async function exportMonth() {
  const text = formatMonthText()
  const pocket = window.sepzok
  if (pocket && sepzok.share && typeof sepzok.share.send === 'function') {
    try {
      const can = typeof sepzok.share.canSend === 'function' ? await sepzok.share.canSend() : true
      if (can) {
        await sepzok.share.send({ text: text, title: '记账 ' + viewY + '年' + viewM + '月' })
        showToast('已导出')
        return
      }
    } catch { /* 预览或失败时走剪贴板 */ }
  }
  try {
    const ok = await copyText(text)
    showToast(ok ? '已复制本月账目' : '无法复制，请长按选择文本')
  } catch { showToast('无法复制，请长按选择文本') }
}

const resetAnalysis = bindDailyAI(() => {
  const month = monthKeyFromParts(viewY, viewM)
  if (!rows.some(row => row.day.slice(0, 7) === month)) return ''
  return '收入 ' + byId('sum-in').textContent + '，支出 ' + byId('sum-out').textContent
}, '简短概括本月收支差额，给出一个下月可追踪的问题。不要推测消费类别。')

function render() {
  resetAnalysis()
  byId('month-label').textContent = viewY + ' 年 ' + viewM + ' 月'
  const mk = monthKeyFromParts(viewY, viewM)
  const allMonth = rows.filter((r) => r.day.slice(0, 7) === mk)
  let inn = 0; let out = 0
  allMonth.forEach((r) => { if (r.type === 'in') inn += r.amount; else out += r.amount })
  byId('sum-in').textContent = money(inn)
  byId('sum-out').textContent = money(out)
  byId('sum-bal').textContent = money(inn - out)

  const list = monthRows().slice().sort((a, b) => {
    if (a.day !== b.day) return a.day < b.day ? 1 : -1
    return b.at - a.at
  })
  byId('month-count').textContent = list.length + ' 笔'
  renderFilter()

  const wrap = byId('ledger-wrap')
  const empty = byId('empty')
  wrap.textContent = ''
  if (!list.length) {
    wrap.hidden = true
    empty.hidden = false
    empty.querySelector('.empty-title').textContent = filterCat ? '这一类本月没有账' : '这个月还没有账'
    empty.querySelector('.empty-lead').textContent = filterCat
      ? '换个分类，或再记一笔。数据只在本机。'
      : '点「记一笔」，写下金额与分类。数据只在本机。'
    return
  }
  wrap.hidden = false
  empty.hidden = true

  let last = ''
  let ul = null
  list.forEach((r) => {
    if (r.day !== last) {
      last = r.day
      const [y, m, d] = r.day.split('-').map(Number)
      const dt = new Date(y, m - 1, d)
      const h = document.createElement('h3')
      h.className = 'day-head'
      h.textContent = m + ' 月 ' + d + ' 日 周' + WEEKDAYS[dt.getDay()]
      wrap.appendChild(h)
      ul = document.createElement('ul')
      ul.className = 'ledger'
      wrap.appendChild(ul)
    }
    const li = document.createElement('li')
    li.className = 'row'
    li.tabIndex = 0
    const open = () => openSheet('form', r)
    li.addEventListener('click', open)
    li.addEventListener('keydown', (e) => {
      if (e.target !== li) return
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() }
    })
    const main = document.createElement('div')
    main.className = 'row-main'
    const cat = document.createElement('p')
    cat.className = 'row-cat'
    cat.textContent = r.cat
    const note = document.createElement('p')
    note.className = 'row-note'
    note.textContent = r.note || (r.type === 'in' ? '收入' : '支出')
    main.appendChild(cat); main.appendChild(note)
    const amt = document.createElement('span')
    amt.className = 'row-amt ' + (r.type === 'in' ? 'is-in' : 'is-out')
    amt.textContent = (r.type === 'in' ? '+' : '−') + money(r.amount)
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'row-del'
    del.textContent = '删'
    del.addEventListener('click', (e) => {
      e.stopPropagation()
      deleteRow(r.id)
    })
    li.appendChild(main); li.appendChild(amt); li.appendChild(del)
    ul.appendChild(li)
  })
}

function deleteRow(id) {
  rows = rows.filter((x) => x.id !== id)
  if (!persistRows()) return
  showToast('已删')
  if (sheetMode === 'form' && editingId === id) closeSheet()
  render()
}

function shiftMonth(delta) {
  const d = new Date(viewY, viewM - 1 + delta, 1)
  viewY = d.getFullYear()
  viewM = d.getMonth() + 1
  render()
}

byId('btn-add').addEventListener('click', () => openSheet('form'))
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('btn-prev-month').addEventListener('click', () => shiftMonth(-1))
byId('btn-next-month').addEventListener('click', () => shiftMonth(1))
byId('btn-export').addEventListener('click', () => { exportMonth() })
byId('btn-cats').addEventListener('click', () => openSheet('cats'))
byId('btn-clear-month').addEventListener('click', () => openSheet('confirm'))
byId('btn-confirm-no').addEventListener('click', closeSheet)
byId('btn-confirm-yes').addEventListener('click', () => {
  const mk = monthKeyFromParts(viewY, viewM)
  rows = rows.filter((r) => r.day.slice(0, 7) !== mk)
  if (!persistRows()) return
  closeSheet(); showToast('本月已清空'); render()
})
byId('btn-cat-add').addEventListener('click', addCat)
byId('btn-form-del').addEventListener('click', () => {
  if (!editingId) return
  deleteRow(editingId)
})
byId('btn-save').addEventListener('click', () => {
  const amount = parseAmount(byId('amount').value)
  if (amount == null) { showToast('请填写大于 0 的金额'); return }
  const day = resolveDraftDay()
  if (!day) { showToast('请填写有效日期，如 2026-08-01'); return }
  const cat = draftCat || meta.cats[0] || '其他'
  const note = (byId('note').value || '').trim()
  if (editingId) {
    rows = rows.map((r) => r.id === editingId
      ? { ...r, type: draftType, amount, cat, note, day }
      : r)
  } else {
    rows.push({
      id: uid(), type: draftType, amount, cat, note, day, at: Date.now(),
    })
  }
  if (!persistRows()) return
  const [y, m] = day.split('-').map(Number)
  viewY = y; viewM = m
  const wasEdit = Boolean(editingId)
  closeSheet(); showToast(wasEdit ? '已保存' : '已入账'); render()
})

render()
publishListPreview()
