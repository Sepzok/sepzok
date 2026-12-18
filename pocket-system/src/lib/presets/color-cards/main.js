/**
 * 配色卡 — 四色一组 · 点色块复制 HEX
 * storage: pocket-color-cards-*
 */
const PREFIX = 'pocket-color-cards-'
const KEYS = { palettes: PREFIX + 'palettes', seeded: PREFIX + 'seeded' }
const HEX = /^#([0-9A-Fa-f]{6})$/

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

function normHex(raw) {
  const t = String(raw || '').trim()
  const withHash = t.charAt(0) === '#' ? t : '#' + t
  if (!HEX.test(withHash)) return null
  return withHash.toUpperCase()
}

function luminance(hex) {
  const n = hex.slice(1)
  const r = parseInt(n.slice(0, 2), 16) / 255
  const g = parseInt(n.slice(2, 4), 16) / 255
  const b = parseInt(n.slice(4, 6), 16) / 255
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function seedPalettes() {
  return [
    {
      id: uid(),
      title: '印刷四色（近似）',
      colors: ['#00AEEF', '#EC008C', '#FFF200', '#231F20'],
    },
    {
      id: uid(),
      title: 'Material 蓝琥珀',
      colors: ['#1976D2', '#FFA000', '#212121', '#FAFAFA'],
    },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.palettes, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.palettes, seedPalettes())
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

/** @type {{ id: string, title: string, colors: string[] }[]} */
let palettes = loadJSON(KEYS.palettes, [])
if (!Array.isArray(palettes)) palettes = []
palettes = palettes.map((p) => {
  const colors = Array.isArray(p.colors) ? p.colors.map(normHex).filter(Boolean) : []
  while (colors.length < 4) colors.push('#CCCCCC')
  return {
    id: String(p.id || uid()),
    title: String(p.title || '未命名'),
    colors: colors.slice(0, 4),
  }
})

/** @type {string | null} */
let editingId = null
/** @type {string | null} */
let pendingDelete = null

function persist() { return saveJSON(KEYS.palettes, palettes) }

async function copyHex(hex) {
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      showToast('当前环境不能复制', 'error')
      return
    }
    await navigator.clipboard.writeText(hex)
    showToast('已复制 ' + hex)
  } catch {
    showToast('复制失败', 'error')
  }
}

function updateHexPreviews() {
  for (let i = 0; i < 4; i++) {
    const hex = normHex(byId('hex-' + i).value)
    byId('prev-' + i).style.background = hex || 'var(--color-paper-2)'
  }
}

function openSheet(pal) {
  editingId = pal ? pal.id : null
  byId('sheet-title').textContent = pal ? '改这组' : '新建卡'
  byId('btn-save').textContent = pal ? '保存修改' : '收入卡册'
  byId('pal-title').value = pal ? pal.title : ''
  for (let i = 0; i < 4; i++) {
    byId('hex-' + i).value = pal ? pal.colors[i] : ''
  }
  updateHexPreviews()
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  byId('confirm').hidden = true
  document.body.classList.add('modal-open')
  window.setTimeout(() => byId('pal-title').focus(), 50)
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
  const p = palettes.find((x) => x.id === id)
  byId('confirm-lead').textContent = p ? '将撤掉「' + p.title + '」。删除后不能恢复。' : '删除后不能恢复。'
  byId('scrim').hidden = false
  byId('confirm').hidden = false
  byId('sheet').hidden = true
  document.body.classList.add('modal-open')
}

function render() {
  byId('count').textContent = palettes.length + ' 组 / 每组 4 色'
  const root = byId('list')
  const empty = byId('empty')
  root.textContent = ''
  if (!palettes.length) {
    root.hidden = true
    empty.hidden = false
    return
  }
  root.hidden = false
  empty.hidden = true
  palettes.forEach((p) => {
    const board = document.createElement('article')
    board.className = 'board'
    const head = document.createElement('div')
    head.className = 'board-head'
    const title = document.createElement('h2')
    title.className = 'board-title'
    title.textContent = p.title
    const tools = document.createElement('div')
    tools.className = 'board-tools'
    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'btn btn-ghost btn-sm'
    edit.textContent = '改'
    edit.addEventListener('click', () => openSheet(p))
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn btn-ghost btn-sm'
    del.textContent = '撤'
    del.addEventListener('click', () => openConfirm(p.id))
    tools.appendChild(edit)
    tools.appendChild(del)
    head.appendChild(title)
    head.appendChild(tools)
    const grid = document.createElement('div')
    grid.className = 'swatches'
    p.colors.forEach((hex) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'swatch' + (luminance(hex) > 0.72 ? '' : ' is-light')
      btn.style.background = hex
      btn.setAttribute('aria-label', '复制 ' + hex)
      const lab = document.createElement('span')
      lab.className = 'swatch-hex'
      lab.textContent = hex
      btn.appendChild(lab)
      btn.addEventListener('click', () => copyHex(hex))
      grid.appendChild(btn)
    })
    board.appendChild(head)
    board.appendChild(grid)
    root.appendChild(board)
  })
}

byId('btn-add').addEventListener('click', () => openSheet(null))
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
for (let i = 0; i < 4; i++) {
  byId('hex-' + i).addEventListener('input', updateHexPreviews)
}
byId('btn-save').addEventListener('click', () => {
  const title = (byId('pal-title').value || '').trim()
  if (!title) { showToast('先写下标题', 'error'); return }
  const colors = []
  for (let i = 0; i < 4; i++) {
    const hex = normHex(byId('hex-' + i).value)
    if (!hex) { showToast('第 ' + (i + 1) + ' 色不是 #RRGGBB', 'error'); return }
    colors.push(hex)
  }
  const wasEdit = !!editingId
  if (editingId) {
    const target = palettes.find((x) => x.id === editingId)
    if (!target) { showToast('这组不在了', 'error'); closeSheet(); return }
    target.title = title
    target.colors = colors
  } else {
    palettes.push({ id: uid(), title, colors })
  }
  if (!persist()) return
  closeSheet()
  showToast(wasEdit ? '已保存' : '已收入卡册')
  render()
})
byId('btn-confirm-no').addEventListener('click', closeSheet)
byId('btn-confirm-yes').addEventListener('click', () => {
  if (!pendingDelete) { closeSheet(); return }
  palettes = palettes.filter((x) => x.id !== pendingDelete)
  pendingDelete = null
  if (!persist()) return
  closeSheet()
  showToast('已撤掉')
  render()
})

render()
