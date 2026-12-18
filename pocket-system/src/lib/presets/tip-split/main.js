/**
 * 聚餐分账 — 账单 / 税 / 小费 / 人数 / 人均取整
 * storage: pocket-tip-split-*
 */
const PREFIX = 'pocket-tip-split-'
const KEYS = { settings: PREFIX + 'settings', seeded: PREFIX + 'seeded' }
const TIP_PRESETS = [0, 10, 15, 18, 20]
const CUSTOM = 'custom'

function byId(id) { return document.getElementById(id) }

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

function money(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}
function fmt(n) {
  return money(n).toFixed(2)
}
function parseBill(raw) {
  const t = String(raw || '').trim().replace(/,/g, '')
  if (!t) return 0
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0) return null
  return money(n)
}

function defaultSettings() {
  return {
    bill: '288',
    taxPct: 0,
    tipMode: 15,
    customTip: 12,
    people: 3,
    names: ['', '', ''],
    namesOpen: false,
    round: 'exact',
  }
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.settings, null)
  if (!existing || typeof existing !== 'object') saveJSON(KEYS.settings, defaultSettings())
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

let settings = loadJSON(KEYS.settings, defaultSettings())
if (!settings || typeof settings !== 'object') settings = defaultSettings()
settings = {
  ...defaultSettings(),
  ...settings,
  names: Array.isArray(settings.names) ? settings.names.map((n) => String(n || '')) : [],
  taxPct: Math.max(0, Math.min(25, Number(settings.taxPct) || 0)),
  customTip: Math.max(0, Math.min(40, Number(settings.customTip) || 12)),
  people: Math.max(1, Math.min(20, Number(settings.people) || 3)),
  round: ['exact', 'up', 'down'].includes(settings.round) ? settings.round : 'exact',
  tipMode: settings.tipMode === CUSTOM || TIP_PRESETS.includes(Number(settings.tipMode))
    ? settings.tipMode
    : 15,
}

function persist() {
  const ok = saveJSON(KEYS.settings, settings)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  const c = compute()
  if (!c.ok) return ''
  return settings.people + ' 人 · 人均 ' + c.per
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

function tipPct() {
  return settings.tipMode === CUSTOM ? settings.customTip : Number(settings.tipMode) || 0
}

function syncNames() {
  const next = settings.names.slice(0, settings.people)
  while (next.length < settings.people) next.push('')
  settings.names = next
}

function compute() {
  const bill = parseBill(settings.bill)
  if (bill == null) {
    return { ok: false, bill: 0, tax: 0, tip: 0, total: 0, exact: 0, per: 0, delta: 0 }
  }
  const tax = money(bill * settings.taxPct / 100)
  const tip = money(bill * tipPct() / 100)
  const total = money(bill + tax + tip)
  const exact = settings.people > 0 ? money(total / settings.people) : 0
  let per = exact
  if (settings.round === 'up') per = Math.ceil(exact)
  if (settings.round === 'down') per = Math.floor(exact)
  const roundedTotal = money(per * settings.people)
  return { ok: true, bill, tax, tip, total, exact, per, delta: money(roundedTotal - total) }
}

function renderTips() {
  const row = byId('tip-chips')
  row.textContent = ''
  TIP_PRESETS.forEach((n) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip' + (settings.tipMode === n ? ' is-on' : '')
    b.textContent = n + '%'
    b.addEventListener('click', () => {
      settings.tipMode = n
      persist()
      render()
    })
    row.appendChild(b)
  })
  const custom = document.createElement('button')
  custom.type = 'button'
  custom.className = 'chip' + (settings.tipMode === CUSTOM ? ' is-on' : '')
  custom.textContent = '自定义'
  custom.addEventListener('click', () => {
    settings.tipMode = CUSTOM
    persist()
    render()
  })
  row.appendChild(custom)
}

function renderNames() {
  const wrap = byId('names-wrap')
  wrap.hidden = !settings.namesOpen
  byId('btn-names').textContent = settings.namesOpen ? '收起座位名' : '写座位名'
  const root = byId('name-fields')
  root.textContent = ''
  if (!settings.namesOpen) return
  syncNames()
  settings.names.forEach((name, i) => {
    const row = document.createElement('div')
    row.className = 'name-slot'
    const lab = document.createElement('span')
    lab.className = 'name-idx'
    lab.textContent = '座 ' + (i + 1)
    const input = document.createElement('input')
    input.className = 'field'
    input.type = 'text'
    input.maxLength = 12
    input.placeholder = '可选'
    input.value = name
    input.setAttribute('aria-label', '座位 ' + (i + 1) + ' 名字')
    input.addEventListener('input', () => {
      settings.names[i] = input.value
      persist()
      renderSeats(compute())
    })
    row.appendChild(lab)
    row.appendChild(input)
    root.appendChild(row)
  })
}

function renderSeats(c) {
  const ul = byId('seats')
  ul.textContent = ''
  syncNames()
  for (let i = 0; i < settings.people; i++) {
    const li = document.createElement('li')
    li.className = 'seat'
    const n = document.createElement('span')
    n.className = 'seat-name'
    n.textContent = (settings.names[i] || '').trim() || ('座位 ' + (i + 1))
    const a = document.createElement('span')
    a.className = 'seat-amt'
    a.textContent = fmt(c.per)
    li.appendChild(n)
    li.appendChild(a)
    ul.appendChild(li)
  }
}

function render() {
  byId('check-no').textContent = 'No. ' + String(settings.people).padStart(2, '0') + ' · ' + settings.round
  byId('bill').value = settings.bill
  byId('tax-val').textContent = String(settings.taxPct)
  byId('tax-hint').textContent = settings.taxPct + '%'
  byId('people-val').textContent = String(settings.people)
  byId('tip-custom-val').textContent = String(settings.customTip)
  byId('custom-tip-wrap').hidden = settings.tipMode !== CUSTOM
  document.querySelectorAll('#round-chips .chip').forEach((b) => {
    b.classList.toggle('is-on', b.getAttribute('data-round') === settings.round)
  })
  renderTips()
  renderNames()

  const c = compute()
  if (!c.ok) {
    byId('out-tax').textContent = '—'
    byId('out-tip').textContent = '—'
    byId('out-total').textContent = '—'
    byId('out-exact').textContent = '—'
    byId('out-per').textContent = '—'
    byId('delta-row').hidden = true
    byId('seats').textContent = ''
    return
  }
  byId('out-tax').textContent = fmt(c.tax)
  byId('out-tip').textContent = fmt(c.tip)
  byId('out-total').textContent = fmt(c.total)
  byId('out-exact').textContent = fmt(c.exact)
  const labels = { exact: '人均', up: '人均（进位）', down: '人均（退位）' }
  byId('per-label').textContent = labels[settings.round] || '人均'
  byId('out-per').textContent = fmt(c.per)
  const deltaRow = byId('delta-row')
  if (settings.round === 'exact' || c.delta === 0) {
    deltaRow.hidden = true
  } else {
    deltaRow.hidden = false
    byId('out-delta').textContent = (c.delta > 0 ? '+' : '') + fmt(c.delta)
  }
  renderSeats(c)
}

byId('bill').addEventListener('input', () => {
  settings.bill = byId('bill').value
  persist()
  const c = compute()
  if (!c.ok) return
  byId('out-tax').textContent = fmt(c.tax)
  byId('out-tip').textContent = fmt(c.tip)
  byId('out-total').textContent = fmt(c.total)
  byId('out-exact').textContent = fmt(c.exact)
  byId('out-per').textContent = fmt(c.per)
  renderSeats(c)
})
byId('bill').addEventListener('change', () => {
  const n = parseBill(settings.bill)
  if (n == null) { showToast('金额格式不对', 'error'); return }
  settings.bill = n === 0 && !String(settings.bill).trim() ? '' : String(n)
  persist()
  render()
})
byId('tax-minus').addEventListener('click', () => {
  settings.taxPct = Math.max(0, settings.taxPct - 1)
  persist(); render()
})
byId('tax-plus').addEventListener('click', () => {
  settings.taxPct = Math.min(25, settings.taxPct + 1)
  persist(); render()
})
byId('tip-minus').addEventListener('click', () => {
  settings.customTip = Math.max(0, settings.customTip - 1)
  settings.tipMode = CUSTOM
  persist(); render()
})
byId('tip-plus').addEventListener('click', () => {
  settings.customTip = Math.min(40, settings.customTip + 1)
  settings.tipMode = CUSTOM
  persist(); render()
})
byId('people-minus').addEventListener('click', () => {
  settings.people = Math.max(1, settings.people - 1)
  syncNames(); persist(); render()
})
byId('people-plus').addEventListener('click', () => {
  settings.people = Math.min(20, settings.people + 1)
  syncNames(); persist(); render()
})
byId('btn-names').addEventListener('click', () => {
  settings.namesOpen = !settings.namesOpen
  persist(); render()
})
byId('round-chips').addEventListener('click', (e) => {
  const btn = e.target.closest('.chip')
  if (!btn) return
  settings.round = btn.getAttribute('data-round') || 'exact'
  persist(); render()
})

render()
publishListPreview()
