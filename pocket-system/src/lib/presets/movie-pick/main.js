/**
 * 今晚看 — Ticket Stub · pocket-movie-pick-*
 */
const PREFIX = 'pocket-movie-pick-'
const KEYS = { films: PREFIX + 'films', seeded: PREFIX + 'seeded', last: PREFIX + 'last' }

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

function seedFilms() {
  return [
    { id: uid(), title: '花样年华', note: '王家卫，2000', drawn: false },
    { id: uid(), title: '千与千寻', note: '宫崎骏，2001', drawn: false },
    { id: uid(), title: '寄生虫', note: '奉俊昊，2019', drawn: false },
    { id: uid(), title: '罗马假日', note: '威廉·惠勒，1953', drawn: false },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.films, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.films, seedFilms())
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

/** @type {{ id: string, title: string, note: string, drawn: boolean }[]} */
let films = loadJSON(KEYS.films, [])
if (!Array.isArray(films)) films = []
films = films.map((f) => ({
  id: String(f.id || uid()),
  title: String(f.title || '').slice(0, 40),
  note: String(f.note || '').slice(0, 40),
  drawn: !!f.drawn,
}))

let lastId = ''
try { lastId = localStorage.getItem(KEYS.last) || '' } catch { lastId = '' }
let sheetMode = 'form'
/** @type {string | null} */
let pendingDelete = null

function persist() {
  const ok = saveJSON(KEYS.films, films)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  const last = films.find((f) => f.id === lastId)
  if (last) return '今晚：' + last.title
  const unused = films.filter((f) => !f.drawn).length
  if (!films.length) return ''
  return '片单 ' + films.length + ' · 未抽 ' + unused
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

function openSheet(mode, deleteId) {
  sheetMode = mode
  pendingDelete = deleteId || null
  byId('sheet-form').hidden = mode !== 'form'
  byId('sheet-confirm').hidden = mode !== 'confirm'
  byId('sheet-title').textContent = mode === 'form' ? '加一部' : '去掉这部'
  if (mode === 'form') {
    byId('film-title').value = ''
    byId('film-note').value = ''
  } else {
    const f = films.find((x) => x.id === pendingDelete)
    byId('confirm-lead').textContent = f ? '去掉「' + f.title + '」？不能恢复。' : '去掉这部？'
  }
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  if (mode === 'form') window.setTimeout(() => byId('film-title').focus(), 50)
}
function closeSheet() {
  pendingDelete = null
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
}

function render() {
  const unused = films.filter((f) => !f.drawn)
  byId('summary').textContent = '片单 ' + films.length + ' · 未抽 ' + unused.length
  byId('seat').textContent = unused.length ? 'A 排 · 还有 ' + unused.length + ' 张未撕' : 'A 排 · 都抽过了'
  byId('btn-draw').disabled = unused.length === 0
  const last = films.find((f) => f.id === lastId)
  const picked = byId('picked')
  if (last) {
    picked.hidden = false
    byId('picked-title').textContent = last.title
  } else {
    picked.hidden = true
  }
  const list = byId('list')
  const empty = byId('empty')
  list.textContent = ''
  if (!films.length) { list.hidden = true; empty.hidden = false; return }
  list.hidden = false
  empty.hidden = true
  films.forEach((f) => {
    const li = document.createElement('li')
    li.className = 'card' + (f.drawn ? ' is-drawn' : '')
    const mid = document.createElement('div')
    const t = document.createElement('p')
    t.className = 'title'
    t.textContent = f.title
    mid.appendChild(t)
    if (f.note) {
      const n = document.createElement('p')
      n.className = 'note'
      n.textContent = f.note
      mid.appendChild(n)
    }
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'del'
    del.textContent = '去掉'
    del.addEventListener('click', () => openSheet('confirm', f.id))
    li.appendChild(mid)
    li.appendChild(del)
    list.appendChild(li)
  })
}

byId('btn-draw').addEventListener('click', () => {
  const unused = films.filter((f) => !f.drawn)
  if (!unused.length) { showToast('没有未抽的片子，先重置或加一部'); return }
  const pick = unused[Math.floor(Math.random() * unused.length)]
  pick.drawn = true
  lastId = pick.id
  try { localStorage.setItem(KEYS.last, lastId) } catch { showToast('本地保存失败，空间可能已满'); return }
  if (!persist()) return
  showToast('抽出 · ' + pick.title)
  render()
})
byId('btn-reset').addEventListener('click', () => {
  if (!films.some((f) => f.drawn)) { showToast('还没有已抽的'); return }
  films.forEach((f) => { f.drawn = false })
  lastId = ''
  try { localStorage.removeItem(KEYS.last) } catch { /* ignore */ }
  if (!persist()) return
  showToast('已抽标记已清，可以再抽')
  render()
})
byId('btn-add').addEventListener('click', () => openSheet('form'))
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('btn-save').addEventListener('click', () => {
  const title = (byId('film-title').value || '').trim()
  const note = (byId('film-note').value || '').trim()
  if (!title) { showToast('先写片名'); return }
  films.push({ id: uid(), title: title.slice(0, 40), note: note.slice(0, 40), drawn: false })
  if (!persist()) return
  closeSheet()
  showToast('已放入 · ' + title)
  render()
})
byId('btn-confirm-no').addEventListener('click', closeSheet)
byId('btn-confirm-yes').addEventListener('click', () => {
  const f = films.find((x) => x.id === pendingDelete)
  if (!f) { closeSheet(); return }
  films = films.filter((x) => x.id !== f.id)
  if (lastId === f.id) {
    lastId = ''
    try { localStorage.removeItem(KEYS.last) } catch { /* ignore */ }
  }
  if (!persist()) return
  closeSheet()
  showToast('已去掉 · ' + f.title)
  render()
})

render()
publishListPreview()
