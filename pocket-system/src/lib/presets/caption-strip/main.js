/**
 * 字幕条 — 40 字 · 三底 · 预览 · 片单
 * storage: pocket-caption-strip-*
 */
const PREFIX = 'pocket-caption-strip-'
const KEYS = {
  favs: PREFIX + 'favs',
  draft: PREFIX + 'draft',
  seeded: PREFIX + 'seeded',
}
const STYLES = [
  { id: 'w', label: '白底黑字' },
  { id: 'k', label: '黑底白字' },
  { id: 'y', label: '黄底黑字' },
]
const MAX = 40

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

function seedFavs() {
  return [
    { id: uid(), text: '今日份收工，明天见', style: 'w' },
    { id: uid(), text: '这一镜留给晚霞', style: 'y' },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.favs, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.favs, seedFavs())
  if (!loadJSON(KEYS.draft, null)) {
    saveJSON(KEYS.draft, { text: '今日份收工，明天见', style: 'w' })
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
    if (!(t instanceof HTMLElement) || !t.matches('input, textarea')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

/** @type {{ id: string, text: string, style: string }[]} */
let favs = loadJSON(KEYS.favs, [])
if (!Array.isArray(favs)) favs = []
favs = favs.map((f) => ({
  id: String(f.id || uid()),
  text: String(f.text || '').slice(0, MAX),
  style: STYLES.some((s) => s.id === f.style) ? f.style : 'w',
}))

let draft = loadJSON(KEYS.draft, { text: '', style: 'w' })
if (!draft || typeof draft !== 'object') draft = { text: '', style: 'w' }
draft.text = String(draft.text || '').slice(0, MAX)
draft.style = STYLES.some((s) => s.id === draft.style) ? draft.style : 'w'

/** @type {string | null} */
let pendingDelete = null

function persistFavs() { return saveJSON(KEYS.favs, favs) }
function persistDraft() { return saveJSON(KEYS.draft, draft) }

function styleLabel(id) {
  const s = STYLES.find((x) => x.id === id)
  return s ? s.label : '白底黑字'
}

async function copyText(text) {
  const t = String(text || '').trim()
  if (!t) { showToast('没有可复制的正文', 'error'); return }
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      showToast('当前环境不能复制', 'error')
      return
    }
    await navigator.clipboard.writeText(t)
    showToast('已复制正文')
  } catch {
    showToast('复制失败', 'error')
  }
}

function closeConfirm() {
  pendingDelete = null
  byId('scrim').hidden = true
  byId('confirm').hidden = true
  document.body.classList.remove('modal-open')
}
function openConfirm(id) {
  pendingDelete = id
  const f = favs.find((x) => x.id === id)
  byId('confirm-lead').textContent = f ? '将剪掉「' + f.text + '」。删除后不能恢复。' : '删除后不能恢复。'
  byId('scrim').hidden = false
  byId('confirm').hidden = false
  document.body.classList.add('modal-open')
}

function renderPreview() {
  const el = byId('caption-preview')
  const text = (draft.text || '').trim() || '写下字幕'
  el.textContent = text
  el.className = 'caption is-' + draft.style
  byId('caption-text').value = draft.text
  byId('char-count').textContent = String((draft.text || '').length)
}

function renderStyles() {
  const row = byId('style-chips')
  row.textContent = ''
  STYLES.forEach((s) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'chip' + (draft.style === s.id ? ' is-on' : '')
    b.textContent = s.label
    b.addEventListener('click', () => {
      draft.style = s.id
      persistDraft()
      renderPreview()
      renderStyles()
    })
    row.appendChild(b)
  })
}

function renderFavs() {
  byId('fav-count').textContent = favs.length + ' 条'
  const ul = byId('list')
  const empty = byId('empty')
  ul.textContent = ''
  if (!favs.length) {
    ul.hidden = true
    empty.hidden = false
    return
  }
  ul.hidden = false
  empty.hidden = true
  favs.slice().reverse().forEach((f) => {
    const li = document.createElement('li')
    li.className = 'fav'
    const rail = document.createElement('div')
    rail.className = 'fav-rail'
    rail.setAttribute('aria-hidden', 'true')
    const body = document.createElement('div')
    body.className = 'fav-body'
    const t = document.createElement('p')
    t.className = 'fav-text'
    t.textContent = f.text
    const m = document.createElement('p')
    m.className = 'fav-meta'
    m.textContent = styleLabel(f.style)
    const actions = document.createElement('div')
    actions.className = 'fav-actions'
    const use = document.createElement('button')
    use.type = 'button'
    use.className = 'btn btn-primary btn-sm'
    use.textContent = '放到预览'
    use.addEventListener('click', () => {
      draft.text = f.text
      draft.style = f.style
      persistDraft()
      renderPreview()
      renderStyles()
      showToast('已放到预览窗')
    })
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'btn btn-ghost btn-sm'
    copy.textContent = '复制'
    copy.addEventListener('click', () => copyText(f.text))
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn btn-ghost btn-sm'
    del.textContent = '剪掉'
    del.addEventListener('click', () => openConfirm(f.id))
    actions.appendChild(use)
    actions.appendChild(copy)
    actions.appendChild(del)
    body.appendChild(t)
    body.appendChild(m)
    body.appendChild(actions)
    li.appendChild(rail)
    li.appendChild(body)
    ul.appendChild(li)
  })
}

byId('caption-text').addEventListener('input', () => {
  draft.text = (byId('caption-text').value || '').slice(0, MAX)
  persistDraft()
  renderPreview()
})
byId('btn-copy').addEventListener('click', () => copyText(draft.text))
byId('btn-save').addEventListener('click', () => {
  const text = (draft.text || '').trim()
  if (!text) { showToast('先写下字幕', 'error'); return }
  const dup = favs.some((f) => f.text === text && f.style === draft.style)
  if (dup) { showToast('片单里已有这一条'); return }
  favs.push({ id: uid(), text, style: draft.style })
  if (!persistFavs()) return
  showToast('已收入片单')
  renderFavs()
})
byId('scrim').addEventListener('click', closeConfirm)
byId('btn-confirm-no').addEventListener('click', closeConfirm)
byId('btn-confirm-yes').addEventListener('click', () => {
  if (!pendingDelete) { closeConfirm(); return }
  favs = favs.filter((x) => x.id !== pendingDelete)
  pendingDelete = null
  if (!persistFavs()) return
  closeConfirm()
  showToast('已剪掉')
  renderFavs()
})

renderPreview()
renderStyles()
renderFavs()
