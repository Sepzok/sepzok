/**
 * 手帐贴纸本 — 日时间线 + 近七日心情条 + 撰写/编辑 Sheet
 * storage: pocket-journal-sticker-*
 */
const PREFIX = 'pocket-journal-sticker-'
const KEYS = { entries: PREFIX + 'entries', seeded: PREFIX + 'seeded' }
const MOODS = [
  { id: 'calm', label: '平静', color: 'var(--color-calm)' },
  { id: 'bright', label: '明朗', color: 'var(--color-accent)' },
  { id: 'focus', label: '专注', color: 'var(--color-focus)' },
  { id: 'tired', label: '倦怠', color: 'var(--color-tired)' },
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
  } catch { showToast('本地数据读取失败'); return fallback }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch { showToast('本地保存失败，空间可能已满'); return false }
}

function dayKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
function formatDay(key) {
  const d = parseDay(key)
  const week = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
  return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日 · 周' + week
}
function shiftDay(key, delta) {
  const d = parseDay(key)
  d.setDate(d.getDate() + delta)
  return dayKey(d)
}
function timeLabel(at) {
  const d = new Date(at)
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}

function seedEntries() {
  const today = dayKey(new Date())
  const y = shiftDay(today, -1)
  return [
    { id: uid(), day: y, mood: 'calm', text: '晚上散步十分钟，把白天的杂音放下一些。', at: Date.now() - 86400000 },
    { id: uid(), day: today, mood: 'bright', text: '早上阳光很好，先写三件今天真正想做的事。', at: Date.now() - 3600000 },
  ]
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.entries, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.entries, seedEntries())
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

/** @type {{ id: string, day: string, mood: string, text: string, at: number }[]} */
let entries = loadJSON(KEYS.entries, [])
if (!Array.isArray(entries)) entries = []
entries = entries.map((e) => ({
  id: String(e.id || uid()),
  day: String(e.day || dayKey(new Date())),
  mood: MOODS.some((m) => m.id === e.mood) ? e.mood : 'calm',
  text: String(e.text || ''),
  at: Number(e.at) || Date.now(),
}))

let currentDay = dayKey(new Date())
let mood = 'calm'
/** @type {string | null} */
let editingId = null

function persist() {
  const ok = saveJSON(KEYS.entries, entries)
  if (ok) publishListPreview()
  return ok
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function latestEntry() {
  if (!entries.length) return null
  return entries.reduce((best, r) => (r.at > best.at ? r : best), entries[0])
}
function formatListPreview(entry) {
  const label = moodMeta(entry.mood).label
  const text = String(entry.text || '').trim()
  return text ? label + ' · ' + text : label
}
function publishListPreview() {
  if (!hasListPreview()) return
  const entry = latestEntry()
  if (!entry) {
    sepzok.listPreview.clear().catch(function () {})
    return
  }
  sepzok.listPreview.set({ text: formatListPreview(entry), at: entry.at }).catch(function () {})
}
function moodMeta(id) { return MOODS.find((m) => m.id === id) || MOODS[0] }

const resetSuggestion = bindDailyAI(() => byId('entry').value.trim(),
  '保留原意和第一人称，润色这段手记。只返回修改后的文字，不添加事实。')
byId('entry').addEventListener('input', resetSuggestion)

function openSheet(editEntry) {
  resetSuggestion()
  editingId = editEntry ? editEntry.id : null
  byId('compose-title').textContent = editEntry ? '改这一条' : '写一条'
  byId('btn-save').textContent = editEntry ? '保存修改' : '贴上这一页'
  if (editEntry) {
    mood = editEntry.mood
    byId('entry').value = editEntry.text
  } else {
    byId('entry').value = ''
  }
  byId('char-count').textContent = String((byId('entry').value || '').length)
  byId('scrim').hidden = false
  byId('sheet').hidden = false
  document.body.classList.add('modal-open')
  renderMoods()
  window.setTimeout(() => byId('entry').focus(), 50)
}
function closeSheet() {
  resetSuggestion()
  editingId = null
  byId('scrim').hidden = true
  byId('sheet').hidden = true
  document.body.classList.remove('modal-open')
}

function renderMoods() {
  const row = byId('mood-row')
  row.textContent = ''
  MOODS.forEach((m) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'mood-pick' + (mood === m.id ? ' is-on' : '')
    b.style.setProperty('--mood', m.color)
    b.textContent = m.label
    b.addEventListener('click', () => { mood = m.id; renderMoods() })
    row.appendChild(b)
  })
}

function dominantMood(day) {
  const list = entries.filter((e) => e.day === day)
  if (!list.length) return null
  const counts = {}
  list.forEach((e) => { counts[e.mood] = (counts[e.mood] || 0) + 1 })
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0]
}

function renderWeek() {
  const root = byId('week-dots')
  if (!root) return
  root.textContent = ''
  const today = dayKey(new Date())
  for (let i = 6; i >= 0; i--) {
    const key = shiftDay(today, -i)
    const d = parseDay(key)
    const dom = dominantMood(key)
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'week-dot' + (key === currentDay ? ' is-current' : '') + (dom ? ' has-mood' : '')
    btn.setAttribute('role', 'listitem')
    btn.setAttribute('aria-label', formatDay(key) + (dom ? ' · ' + moodMeta(dom).label : ' · 空白'))
    if (dom) btn.style.setProperty('--mood', moodMeta(dom).color)
    btn.innerHTML =
      '<span class="wd-label">' +
      ['日', '一', '二', '三', '四', '五', '六'][d.getDay()] +
      '</span><span class="wd-num">' +
      d.getDate() +
      '</span>'
    btn.addEventListener('click', () => {
      currentDay = key
      render()
    })
    root.appendChild(btn)
  }
}

function render() {
  byId('date-label').textContent = formatDay(currentDay)
  const dayItems = entries.filter((e) => e.day === currentDay).slice().sort((a, b) => b.at - a.at)
  byId('day-count').textContent = dayItems.length + ' 条'
  renderWeek()
  const ol = byId('timeline')
  const empty = byId('empty')
  ol.textContent = ''
  if (!dayItems.length) { ol.hidden = true; empty.hidden = false; return }
  ol.hidden = false; empty.hidden = true
  dayItems.forEach((e) => {
    const m = moodMeta(e.mood)
    const li = document.createElement('li')
    li.className = 'entry'
    li.style.setProperty('--mood', m.color)
    const top = document.createElement('div')
    top.className = 'entry-top'
    const chip = document.createElement('span')
    chip.className = 'mood-chip'
    chip.style.setProperty('--mood', m.color)
    chip.textContent = m.label
    const time = document.createElement('span')
    time.className = 'entry-time'
    time.textContent = timeLabel(e.at)
    top.appendChild(chip); top.appendChild(time)
    const text = document.createElement('p')
    text.className = 'entry-text'
    text.textContent = e.text
    const actions = document.createElement('div')
    actions.className = 'entry-actions'
    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'entry-del'
    edit.textContent = '改一下'
    edit.addEventListener('click', () => openSheet(e))
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'entry-del'
    del.textContent = '撕掉'
    del.addEventListener('click', () => {
      entries = entries.filter((x) => x.id !== e.id)
      if (persist()) { showToast('已撕掉'); render() }
    })
    actions.appendChild(edit)
    actions.appendChild(del)
    li.appendChild(top); li.appendChild(text); li.appendChild(actions)
    ol.appendChild(li)
  })
}

byId('btn-prev').addEventListener('click', () => { currentDay = shiftDay(currentDay, -1); render() })
byId('btn-next').addEventListener('click', () => { currentDay = shiftDay(currentDay, 1); render() })
byId('btn-today').addEventListener('click', () => { currentDay = dayKey(new Date()); render(); showToast('已回到今天') })
byId('btn-compose').addEventListener('click', () => openSheet(null))
byId('btn-close').addEventListener('click', closeSheet)
byId('scrim').addEventListener('click', closeSheet)
byId('entry').addEventListener('input', () => { byId('char-count').textContent = String((byId('entry').value || '').length) })
byId('btn-save').addEventListener('click', () => {
  const text = (byId('entry').value || '').trim()
  if (!text) { showToast('先写一句再贴上'); return }
  const wasEdit = !!editingId
  if (editingId) {
    const target = entries.find((x) => x.id === editingId)
    if (!target) { showToast('条目不存在'); closeSheet(); return }
    target.text = text
    target.mood = mood
    target.at = Date.now()
  } else {
    entries.push({ id: uid(), day: currentDay, mood, text, at: Date.now() })
  }
  if (!persist()) return
  byId('entry').value = ''; byId('char-count').textContent = '0'
  closeSheet(); showToast(wasEdit ? '已保存' : '已贴上'); render()
})

renderMoods()
render()
publishListPreview()
