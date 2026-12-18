/**
 * 需求看板 — 三列 + 移动端 Tab + 详情 Sheet + 首开种子卡片
 */
const PREFIX = 'pocket-req-board-'
const KEYS = { cards: PREFIX + 'cards', seeded: PREFIX + 'seeded' }
const COLS = [
  { key: 'todo', label: '待办' },
  { key: 'doing', label: '进行中' },
  { key: 'done', label: '完成' },
]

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
  } catch {
    showToast('本地数据读取失败')
    return fallback
  }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch { showToast('本地保存失败，空间可能已满'); return false }
}

function seedCards() {
  return [
    { id: uid(), title: '梳理本周需求边界', desc: '列出必须做 / 可延后 / 不做，写进看板。', col: 'todo', prio: 'high', at: Date.now() - 86400000 * 2 },
    { id: uid(), title: '补齐验收清单', desc: '每张卡写清「怎样算完成」。', col: 'doing', prio: 'normal', at: Date.now() - 86400000 },
    { id: uid(), title: '同步进度给协作方', desc: '发一版简短状态，不堆长文。', col: 'done', prio: 'low', at: Date.now() - 3600000 },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.cards, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.cards, seedCards())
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

const PRIOS = ['high', 'normal', 'low']
const PRIO_LABEL = { high: '高', normal: '普通', low: '低' }

/** @type {{ id: string, title: string, desc: string, col: string, prio: string, at: number }[]} */
let cards = loadJSON(KEYS.cards, [])
if (!Array.isArray(cards)) cards = []
cards = cards.map((c) => ({
  id: String(c.id || uid()),
  title: String(c.title || '未命名'),
  desc: String(c.desc || ''),
  col: COLS.some((x) => x.key === c.col) ? c.col : 'todo',
  prio: PRIOS.includes(c.prio) ? c.prio : 'normal',
  at: Number(c.at) || Date.now(),
}))

let activeCol = 'todo'
let detailId = null
let formPrio = 'normal'

function persist() {
  const ok = saveJSON(KEYS.cards, cards)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  if (!cards.length) return ''
  const todo = cards.filter((c) => c.col === 'todo').length
  const doing = cards.filter((c) => c.col === 'doing').length
  const done = cards.filter((c) => c.col === 'done').length
  return '待办 ' + todo + ' · 进行 ' + doing + ' · 完成 ' + done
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
function colIndex(key) { return COLS.findIndex((c) => c.key === key) }
function colLabel(key) { return (COLS.find((c) => c.key === key) || {}).label || key }

function openSheet(id) {
  byId('scrim').hidden = false
  const el = byId(id)
  el.hidden = false
  document.body.classList.add('modal-open')
}
function closeSheets() {
  byId('scrim').hidden = true
  byId('sheet-add').hidden = true
  byId('sheet-detail').hidden = true
  document.body.classList.remove('modal-open')
  detailId = null
}

function moveCard(id, dir) {
  const card = cards.find((c) => c.id === id)
  if (!card) return
  const next = colIndex(card.col) + dir
  if (next < 0 || next >= COLS.length) return
  card.col = COLS[next].key
  if (persist()) {
    showToast('已移到「' + COLS[next].label + '」')
    render()
    if (detailId === id) openDetail(id)
  }
}

function deleteCard(id) {
  cards = cards.filter((c) => c.id !== id)
  if (persist()) {
    showToast('已删除卡片')
    closeSheets()
    render()
  }
}

function syncPrioChips() {
  document.querySelectorAll('#prio-row .prio-chip').forEach((b) => {
    b.classList.toggle('is-on', b.getAttribute('data-prio') === formPrio)
  })
}

function openDetail(id) {
  const card = cards.find((c) => c.id === id)
  if (!card) return
  detailId = id
  byId('detail-title').textContent = card.title
  byId('detail-col').textContent = colLabel(card.col) + ' · 优先级 ' + (PRIO_LABEL[card.prio] || '普通')
  byId('detail-body').textContent = card.desc || '没有补充描述。'
  const edit = byId('detail-edit')
  const editLabel = byId('detail-edit-label')
  edit.hidden = false
  editLabel.hidden = false
  edit.value = card.title
  const actions = byId('detail-actions')
  actions.textContent = ''
  const left = document.createElement('button')
  left.type = 'button'; left.className = 'btn btn-ghost'; left.textContent = '左移'
  left.disabled = colIndex(card.col) === 0
  left.addEventListener('click', () => moveCard(id, -1))
  const right = document.createElement('button')
  right.type = 'button'; right.className = 'btn btn-primary'; right.textContent = '右移'
  right.disabled = colIndex(card.col) === COLS.length - 1
  right.addEventListener('click', () => moveCard(id, 1))
  const saveTitle = document.createElement('button')
  saveTitle.type = 'button'
  saveTitle.className = 'btn btn-ghost'
  saveTitle.textContent = '保存标题'
  saveTitle.style.gridColumn = '1 / -1'
  saveTitle.addEventListener('click', () => {
    const title = (edit.value || '').trim()
    if (!title) { showToast('标题不能为空'); return }
    card.title = title
    if (persist()) { showToast('已更新标题'); openDetail(id); render() }
  })
  const del = document.createElement('button')
  del.type = 'button'; del.className = 'btn btn-danger'; del.textContent = '删除'
  del.style.gridColumn = '1 / -1'
  del.addEventListener('click', () => {
    if (window.confirm('删除这张卡片？')) deleteCard(id)
  })
  actions.appendChild(left); actions.appendChild(right); actions.appendChild(saveTitle); actions.appendChild(del)
  openSheet('sheet-detail')
}

function renderTabs() {
  const tabs = byId('tabs')
  tabs.textContent = ''
  COLS.forEach((col) => {
    const n = cards.filter((c) => c.col === col.key).length
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'tab' + (activeCol === col.key ? ' is-active' : '')
    b.setAttribute('role', 'tab')
    b.setAttribute('aria-selected', activeCol === col.key ? 'true' : 'false')
    b.textContent = col.label + ' ' + n
    b.addEventListener('click', () => { activeCol = col.key; render() })
    tabs.appendChild(b)
  })
}

function prioRank(p) {
  if (p === 'high') return 0
  if (p === 'low') return 2
  return 1
}

function renderProgress() {
  const done = cards.filter((c) => c.col === 'done').length
  const total = cards.length
  byId('prog-count').textContent = done + ' / ' + total + ' 完成'
  const pct = total ? Math.round((done / total) * 100) : 0
  byId('prog-fill').style.width = pct + '%'
}

function render() {
  renderTabs()
  renderProgress()
  const board = byId('board')
  board.textContent = ''
  COLS.forEach((col) => {
    const list = cards.filter((c) => c.col === col.key).slice().sort((a, b) => {
      const pr = prioRank(a.prio) - prioRank(b.prio)
      if (pr) return pr
      return b.at - a.at
    })
    const column = document.createElement('section')
    column.className = 'column' + (activeCol === col.key ? ' is-active' : '')
    column.dataset.col = col.key
    const head = document.createElement('div')
    head.className = 'col-head'
    const title = document.createElement('h2')
    title.className = 'col-title'
    title.textContent = col.label
    const count = document.createElement('span')
    count.className = 'col-count'
    count.textContent = String(list.length)
    head.appendChild(title); head.appendChild(count)
    const body = document.createElement('div')
    body.className = 'col-body'
    if (!list.length) {
      const empty = document.createElement('p')
      empty.className = 'col-empty'
      empty.textContent = col.key === 'todo' ? '点「新建」开始' : '暂无'
      body.appendChild(empty)
    }
    list.forEach((card) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'card'
      const head = document.createElement('div')
      head.className = 'card-head'
      const h = document.createElement('h3')
      h.className = 'card-title'
      h.textContent = card.title
      head.appendChild(h)
      if (card.prio && card.prio !== 'normal') {
        const badge = document.createElement('span')
        badge.className = 'prio-badge prio-' + card.prio
        badge.textContent = PRIO_LABEL[card.prio]
        head.appendChild(badge)
      }
      el.appendChild(head)
      if (card.desc) {
        const d = document.createElement('p')
        d.className = 'card-desc'
        d.textContent = card.desc
        el.appendChild(d)
      }
      el.addEventListener('click', () => openDetail(card.id))
      body.appendChild(el)
    })
    column.appendChild(head); column.appendChild(body)
    board.appendChild(column)
  })
}

byId('prio-row').addEventListener('click', (e) => {
  const btn = e.target.closest('.prio-chip')
  if (!btn) return
  e.preventDefault()
  formPrio = btn.getAttribute('data-prio') || 'normal'
  syncPrioChips()
})

byId('btn-open-add').addEventListener('click', () => {
  byId('form-error').hidden = true
  formPrio = 'normal'
  syncPrioChips()
  openSheet('sheet-add')
  window.setTimeout(() => byId('card-title').focus(), 50)
})
byId('btn-close-add').addEventListener('click', closeSheets)
byId('btn-cancel-add').addEventListener('click', closeSheets)
byId('btn-close-detail').addEventListener('click', closeSheets)
byId('scrim').addEventListener('click', closeSheets)

byId('add-form').addEventListener('submit', (e) => {
  e.preventDefault()
  const title = (byId('card-title').value || '').trim()
  const desc = (byId('card-desc').value || '').trim()
  const err = byId('form-error')
  if (!title) { err.hidden = false; err.textContent = '请填写标题'; return }
  cards.push({ id: uid(), title, desc, col: 'todo', prio: formPrio, at: Date.now() })
  if (!persist()) return
  byId('card-title').value = ''; byId('card-desc').value = ''; err.hidden = true
  formPrio = 'normal'; syncPrioChips()
  closeSheets(); activeCol = 'todo'; showToast('已加入待办'); render()
})

syncPrioChips()
render()
publishListPreview()
