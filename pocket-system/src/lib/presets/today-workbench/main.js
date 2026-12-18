const PREFIX = 'pocket-workbench-'
const KEYS = {
  seeded: PREFIX + 'seeded',
  focus: PREFIX + 'focus',
  todos: PREFIX + 'todos',
  notes: PREFIX + 'notes',
  notesSavedAt: PREFIX + 'notes-saved-at',
  later: PREFIX + 'later',
  todoFilter: PREFIX + 'todo-filter',
}

const POMO_TOTAL = 25 * 60
const POMO_REMIND_TAG = 'today-workbench-pomo'

function hasSepzokRemind() {
  return typeof sepzok !== 'undefined' && sepzok.remind
}

async function schedulePomoReminder(endsAt) {
  if (!hasSepzokRemind()) return
  try {
    let perm = await sepzok.remind.getPermission()
    if (perm === 'default') {
      perm = await sepzok.remind.requestPermission()
    }
    if (perm !== 'granted') return
    await sepzok.remind.cancelAll()
    await sepzok.remind.schedule({
      at: endsAt,
      title: '今日工作台',
      body: '25 分钟到了，该休息一下。',
      tag: POMO_REMIND_TAG,
      mode: 'persist',
    })
  } catch {
    /* ignore */
  }
}

async function clearPomoReminder() {
  if (!hasSepzokRemind()) return
  try {
    await sepzok.remind.cancelAll()
  } catch {
    /* ignore */
  }
}
const NOTES_DEBOUNCE_MS = 400

/** Keep focused inputs above the soft keyboard (iframe / WebView). */
function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vvh', `${window.innerHeight}px`)
      root.style.setProperty('--vv-offset-top', '0px')
      return
    }
    root.style.setProperty('--vvh', `${vv.height}px`)
    root.style.setProperty('--vv-offset-top', `${vv.offsetTop}px`)
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.visualViewport?.addEventListener('scroll', apply)
  window.addEventListener('resize', apply)
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement)) return
    if (!t.matches('input, textarea, select, [contenteditable="true"]')) return
    apply()
    window.setTimeout(() => {
      t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    }, 120)
  })
}

/** @typedef {{ id: string, text: string, must: boolean, done: boolean }} FocusItem */
/** @typedef {{ id: string, text: string, done: boolean, createdAt: number }} TodoItem */
/** @typedef {{ id: string, text: string, done: boolean, createdAt: number }} LaterItem */

const els = {
  todayDate: document.getElementById('today-date'),
  btnClearDemo: document.getElementById('btn-clear-demo'),
  btnClearChecks: document.getElementById('btn-clear-checks'),
  toast: document.getElementById('toast'),
  confirmBackdrop: document.getElementById('confirm-backdrop'),
  confirmMessage: document.getElementById('confirm-message'),
  confirmOk: document.getElementById('confirm-ok'),
  confirmCancel: document.getElementById('confirm-cancel'),
  focusList: document.getElementById('focus-list'),
  focusEmpty: document.getElementById('focus-empty'),
  focusError: document.getElementById('focus-error'),
  btnAddFocus: document.getElementById('btn-add-focus'),
  todoForm: document.getElementById('todo-form'),
  todoInput: document.getElementById('todo-input'),
  todoList: document.getElementById('todo-list'),
  todoEmpty: document.getElementById('todo-empty'),
  todoError: document.getElementById('todo-error'),
  notes: document.getElementById('notes'),
  notesSaved: document.getElementById('notes-saved'),
  laterForm: document.getElementById('later-form'),
  laterInput: document.getElementById('later-input'),
  laterList: document.getElementById('later-list'),
  laterEmpty: document.getElementById('later-empty'),
  laterError: document.getElementById('later-error'),
  pomoDisplay: document.getElementById('pomo-display'),
  pomoStart: document.getElementById('pomo-start'),
  pomoPause: document.getElementById('pomo-pause'),
  pomoReset: document.getElementById('pomo-reset'),
  pomoHint: document.getElementById('pomo-hint'),
  statTodos: document.getElementById('stat-todos'),
  statFocus: document.getElementById('stat-focus'),
  statNotes: document.getElementById('stat-notes'),
  editDialog: document.getElementById('edit-dialog'),
  editForm: document.getElementById('edit-form'),
  editText: document.getElementById('edit-text'),
  editMust: document.getElementById('edit-must'),
  editCancel: document.getElementById('edit-cancel'),
}

/** @type {FocusItem[]} */
let focusItems = []
/** @type {TodoItem[]} */
let todos = []
/** @type {LaterItem[]} */
let laterItems = []
let notesText = ''
let todoFilter = 'all'
/** @type {string | null} */
let editingFocusId = null

let pomoRemaining = POMO_TOTAL
let pomoRunning = false
/** @type {number | null} */
let pomoTimerId = null
let pomoEndsAt = 0

/** @type {ReturnType<typeof setTimeout> | null} */
let notesTimer = null
/** @type {ReturnType<typeof setTimeout> | null} */
let toastTimer = null
/** @type {((ok: boolean) => void) | null} */
let confirmResolver = null

function uid() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    showToast('本地数据读取失败，已使用空数据')
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    showToast('保存失败：存储空间可能已满')
    return false
  }
}

function saveText(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    showToast('保存失败：存储空间可能已满')
    return false
  }
}

function showToast(message) {
  els.toast.hidden = false
  els.toast.textContent = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    els.toast.hidden = true
  }, 2800)
}

function showError(el, message) {
  if (!message) {
    el.hidden = true
    el.textContent = ''
    return
  }
  el.hidden = false
  el.textContent = message
}

function askConfirm(message) {
  return new Promise((resolve) => {
    confirmResolver = resolve
    els.confirmMessage.textContent = message
    els.confirmBackdrop.hidden = false
    els.confirmOk.focus()
  })
}

function closeConfirm(ok) {
  els.confirmBackdrop.hidden = true
  if (confirmResolver) {
    const r = confirmResolver
    confirmResolver = null
    r(ok)
  }
}

function formatDateLabel(d = new Date()) {
  const week = ['日', '一', '二', '三', '四', '五', '六']
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}年${m}月${day}日 星期${week[d.getDay()]}`
}

function formatSavedAt(ts) {
  if (!ts) return '尚未保存'
  const d = new Date(Number(ts))
  if (Number.isNaN(d.getTime())) return '尚未保存'
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `已保存 ${hh}:${mm}:${ss}`
}

function formatPomo(sec) {
  const s = Math.max(0, Math.floor(sec))
  const m = String(Math.floor(s / 60)).padStart(2, '0')
  const r = String(s % 60).padStart(2, '0')
  return `${m}:${r}`
}

function isHttpUrl(text) {
  try {
    const u = new URL(text.trim())
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

function seedDemoIfNeeded() {
  const already = localStorage.getItem(KEYS.seeded)
  const hasAny =
    localStorage.getItem(KEYS.focus) != null ||
    localStorage.getItem(KEYS.todos) != null ||
    localStorage.getItem(KEYS.notes) != null ||
    localStorage.getItem(KEYS.later) != null
  if (already === '1' || hasAny) {
    if (already === '1') els.btnClearDemo.hidden = false
    return
  }

  focusItems = [
    { id: uid(), text: '把最重要的一件事推进到可交付', must: true, done: false },
    { id: uid(), text: '回复两条关键消息', must: false, done: false },
  ]
  todos = [
    { id: uid(), text: '整理今日会议纪要', done: false, createdAt: Date.now() - 3000 },
    { id: uid(), text: '备份本周资料', done: true, createdAt: Date.now() - 2000 },
    { id: uid(), text: '检查待办优先级', done: false, createdAt: Date.now() - 1000 },
  ]
  laterItems = [
    {
      id: uid(),
      text: 'https://developer.mozilla.org/zh-CN/docs/Web/API/Notification',
      done: false,
      createdAt: Date.now(),
    },
    { id: uid(), text: '周末再读那篇设计短文', done: false, createdAt: Date.now() + 1 },
  ]
  notesText =
    '这是示例笔记。断网也可写；内容保存在本机 localStorage。\n改完后稍等片刻，顶部会显示「已保存」时间。'

  persistFocus()
  persistTodos()
  persistLater()
  saveText(KEYS.notes, notesText)
  saveText(KEYS.notesSavedAt, String(Date.now()))
  saveText(KEYS.seeded, '1')
  els.btnClearDemo.hidden = false
}

function persistFocus() {
  if (!saveJSON(KEYS.focus, focusItems)) return
  publishListPreview()
}

function persistTodos() {
  if (!saveJSON(KEYS.todos, todos)) return
  publishListPreview()
}

function persistLater() {
  if (!saveJSON(KEYS.later, laterItems)) return
  publishListPreview()
}

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  const open = todos.filter((t) => !t.done).length
  return '待办 ' + open + ' · 今日焦点 ' + focusItems.length + ' 项'
}
function publishListPreview() {
  if (!hasListPreview()) return
  sepzok.listPreview.set({ text: formatListPreview() }).catch(function () {})
}

function loadState() {
  seedDemoIfNeeded()
  focusItems = loadJSON(KEYS.focus, focusItems)
  todos = loadJSON(KEYS.todos, todos)
  laterItems = loadJSON(KEYS.later, laterItems)
  notesText = localStorage.getItem(KEYS.notes) ?? notesText
  todoFilter = localStorage.getItem(KEYS.todoFilter) || 'all'
  if (!['all', 'open', 'done'].includes(todoFilter)) todoFilter = 'all'
  if (!Array.isArray(focusItems)) focusItems = []
  if (!Array.isArray(todos)) todos = []
  if (!Array.isArray(laterItems)) laterItems = []
}

function sortedTodos() {
  const list = [...todos].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    return (b.createdAt || 0) - (a.createdAt || 0)
  })
  if (todoFilter === 'open') return list.filter((t) => !t.done)
  if (todoFilter === 'done') return list.filter((t) => t.done)
  return list
}

function renderFocus() {
  els.focusList.innerHTML = ''
  focusItems.forEach((item, index) => {
    const li = document.createElement('li')
    li.className = 'item' + (item.done ? ' is-done' : '')
    li.dataset.id = item.id

    const check = document.createElement('button')
    check.type = 'button'
    check.className = 'check'
    check.setAttribute('role', 'checkbox')
    check.setAttribute('aria-checked', item.done ? 'true' : 'false')
    check.setAttribute('aria-label', item.done ? '标为未完成' : '标为完成')
    check.addEventListener('click', () => {
      item.done = !item.done
      persistFocus()
      renderAll()
    })

    const body = document.createElement('div')
    body.className = 'item-text'
    body.textContent = item.text
    if (item.must) {
      const meta = document.createElement('div')
      meta.className = 'item-meta'
      const badge = document.createElement('span')
      badge.className = 'badge'
      badge.textContent = '今日必做'
      meta.appendChild(badge)
      body.appendChild(meta)
    }

    const actions = document.createElement('div')
    actions.className = 'item-actions'

    const up = document.createElement('button')
    up.type = 'button'
    up.className = 'btn-icon'
    up.textContent = '↑'
    up.title = '上移'
    up.setAttribute('aria-label', '上移')
    up.disabled = index === 0
    up.addEventListener('click', () => moveFocus(index, -1))

    const down = document.createElement('button')
    down.type = 'button'
    down.className = 'btn-icon'
    down.textContent = '↓'
    down.title = '下移'
    down.setAttribute('aria-label', '下移')
    down.disabled = index === focusItems.length - 1
    down.addEventListener('click', () => moveFocus(index, 1))

    const edit = document.createElement('button')
    edit.type = 'button'
    edit.className = 'btn-icon'
    edit.textContent = '改'
    edit.title = '编辑'
    edit.setAttribute('aria-label', '编辑')
    edit.addEventListener('click', () => openEditFocus(item))

    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn-icon'
    del.textContent = '删'
    del.title = '删除'
    del.setAttribute('aria-label', '删除')
    del.addEventListener('click', async () => {
      const ok = await askConfirm(`删除焦点「${item.text}」？`)
      if (!ok) return
      focusItems = focusItems.filter((f) => f.id !== item.id)
      persistFocus()
      renderAll()
    })

    actions.append(up, down, edit, del)
    li.append(check, body, actions)
    els.focusList.appendChild(li)
  })

  els.focusEmpty.hidden = focusItems.length > 0
}

function moveFocus(index, delta) {
  const next = index + delta
  if (next < 0 || next >= focusItems.length) return
  const copy = [...focusItems]
  const [row] = copy.splice(index, 1)
  copy.splice(next, 0, row)
  focusItems = copy
  persistFocus()
  renderAll()
}

function setMustToggle(on) {
  els.editMust.setAttribute('aria-pressed', on ? 'true' : 'false')
  els.editMust.textContent = on ? '已标为今日必做' : '标为今日必做'
}

function openEditFocus(item) {
  editingFocusId = item.id
  els.editText.value = item.text
  setMustToggle(!!item.must)
  if (typeof els.editDialog.showModal === 'function') {
    els.editDialog.showModal()
  } else {
    els.editDialog.setAttribute('open', '')
  }
  els.editText.focus()
  els.editText.select()
}

function closeEditDialog() {
  editingFocusId = null
  if (typeof els.editDialog.close === 'function') {
    els.editDialog.close()
  } else {
    els.editDialog.removeAttribute('open')
  }
}

function renderTodos() {
  els.todoList.innerHTML = ''
  const list = sortedTodos()
  list.forEach((item) => {
    const li = document.createElement('li')
    li.className = 'item' + (item.done ? ' is-done' : '')

    const check = document.createElement('button')
    check.type = 'button'
    check.className = 'check'
    check.setAttribute('role', 'checkbox')
    check.setAttribute('aria-checked', item.done ? 'true' : 'false')
    check.setAttribute('aria-label', item.done ? '标为未完成' : '标为完成')
    check.addEventListener('click', () => {
      item.done = !item.done
      persistTodos()
      renderAll()
    })

    const body = document.createElement('div')
    body.className = 'item-text'
    body.textContent = item.text

    const actions = document.createElement('div')
    actions.className = 'item-actions'
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn-icon'
    del.textContent = '删'
    del.setAttribute('aria-label', '删除待办')
    del.addEventListener('click', async () => {
      const ok = await askConfirm(`删除待办「${item.text}」？`)
      if (!ok) return
      todos = todos.filter((t) => t.id !== item.id)
      persistTodos()
      renderAll()
    })
    actions.appendChild(del)

    li.append(check, body, actions)
    els.todoList.appendChild(li)
  })

  els.todoEmpty.hidden = list.length > 0
  document.querySelectorAll('.filter-row .chip').forEach((chip) => {
    chip.classList.toggle('is-active', chip.getAttribute('data-filter') === todoFilter)
  })
}

function renderLater() {
  els.laterList.innerHTML = ''
  const list = [...laterItems].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    return (b.createdAt || 0) - (a.createdAt || 0)
  })

  list.forEach((item) => {
    const li = document.createElement('li')
    li.className = 'item' + (item.done ? ' is-done' : '')

    const check = document.createElement('button')
    check.type = 'button'
    check.className = 'check'
    check.setAttribute('role', 'checkbox')
    check.setAttribute('aria-checked', item.done ? 'true' : 'false')
    check.setAttribute('aria-label', item.done ? '标为未完成' : '标为完成')
    check.addEventListener('click', () => {
      item.done = !item.done
      persistLater()
      renderAll()
    })

    const body = document.createElement('div')
    body.className = 'item-text'
    if (isHttpUrl(item.text)) {
      const a = document.createElement('a')
      a.href = item.text.trim()
      a.textContent = item.text.trim()
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      body.appendChild(a)
    } else {
      body.textContent = item.text
    }

    const actions = document.createElement('div')
    actions.className = 'item-actions'
    const del = document.createElement('button')
    del.type = 'button'
    del.className = 'btn-icon'
    del.textContent = '删'
    del.setAttribute('aria-label', '删除稍后项')
    del.addEventListener('click', async () => {
      const ok = await askConfirm('删除这条稍后处理？')
      if (!ok) return
      laterItems = laterItems.filter((x) => x.id !== item.id)
      persistLater()
      renderAll()
    })
    actions.appendChild(del)

    li.append(check, body, actions)
    els.laterList.appendChild(li)
  })

  els.laterEmpty.hidden = list.length > 0
}

function renderNotes() {
  if (document.activeElement !== els.notes) {
    els.notes.value = notesText
  }
  els.notesSaved.textContent = formatSavedAt(localStorage.getItem(KEYS.notesSavedAt))
}

function renderPomo() {
  els.pomoDisplay.textContent = formatPomo(pomoRemaining)
  els.pomoStart.textContent = pomoRunning ? '进行中' : pomoRemaining < POMO_TOTAL ? '继续' : '开始'
  els.pomoStart.disabled = pomoRunning
}

function renderStats() {
  els.statTodos.textContent = String(todos.filter((t) => !t.done).length)
  els.statFocus.textContent = String(focusItems.length)
  els.statNotes.textContent = String([...notesText].length)
}

function renderAll() {
  renderFocus()
  renderTodos()
  renderLater()
  renderNotes()
  renderPomo()
  renderStats()
}

function scheduleNotesSave() {
  if (notesTimer) clearTimeout(notesTimer)
  els.notesSaved.textContent = '保存中…'
  notesTimer = setTimeout(() => {
    notesText = els.notes.value
    const ok = saveText(KEYS.notes, notesText)
    if (ok) {
      const ts = String(Date.now())
      saveText(KEYS.notesSavedAt, ts)
      els.notesSaved.textContent = formatSavedAt(ts)
      renderStats()
    } else {
      els.notesSaved.textContent = '保存失败'
    }
  }, NOTES_DEBOUNCE_MS)
}

async function clearTodayChecks() {
  const ok = await askConfirm('将清除今日焦点、待办与稍后处理中的全部勾选，确定吗？')
  if (!ok) return
  focusItems.forEach((f) => {
    f.done = false
  })
  todos.forEach((t) => {
    t.done = false
  })
  laterItems.forEach((l) => {
    l.done = false
  })
  persistFocus()
  persistTodos()
  persistLater()
  renderAll()
  showToast('已清空今日勾选')
}

async function clearDemo() {
  const ok = await askConfirm('清除示例数据？你自己添加的内容若仍在示例里也会一并清空。')
  if (!ok) return
  ;[
    KEYS.seeded,
    KEYS.focus,
    KEYS.todos,
    KEYS.notes,
    KEYS.notesSavedAt,
    KEYS.later,
    KEYS.todoFilter,
  ].forEach((k) => localStorage.removeItem(k))
  focusItems = []
  todos = []
  laterItems = []
  notesText = ''
  todoFilter = 'all'
  els.btnClearDemo.hidden = true
  renderAll()
  showToast('已清除示例数据')
}

function tickPomo() {
  if (!pomoRunning) return
  const left = Math.ceil((pomoEndsAt - Date.now()) / 1000)
  pomoRemaining = Math.max(0, left)
  renderPomo()
  if (pomoRemaining <= 0) {
    stopPomoTimer()
    pomoRunning = false
    pomoRemaining = 0
    renderPomo()
    onPomoComplete()
  }
}

function stopPomoTimer() {
  if (pomoTimerId != null) {
    clearInterval(pomoTimerId)
    pomoTimerId = null
  }
}

function startPomo() {
  if (pomoRunning) return
  if (pomoRemaining <= 0) pomoRemaining = POMO_TOTAL
  pomoRunning = true
  pomoEndsAt = Date.now() + pomoRemaining * 1000
  stopPomoTimer()
  pomoTimerId = setInterval(tickPomo, 250)
  els.pomoHint.hidden = true
  renderPomo()
  void schedulePomoReminder(pomoEndsAt)
}

function pausePomo() {
  if (!pomoRunning) return
  tickPomo()
  pomoRunning = false
  stopPomoTimer()
  renderPomo()
  void clearPomoReminder()
}

function resetPomo() {
  pomoRunning = false
  stopPomoTimer()
  pomoRemaining = POMO_TOTAL
  els.pomoHint.hidden = true
  renderPomo()
  void clearPomoReminder()
}

async function onPomoComplete() {
  const pageMsg = '番茄结束，休息一下吧'
  els.pomoHint.hidden = false
  els.pomoHint.textContent = pageMsg
  showToast(pageMsg)
  void clearPomoReminder()
  if (!hasSepzokRemind()) {
    els.pomoHint.textContent = pageMsg + '（当前环境不支持系统通知）'
  }
}

function bindEvents() {
  els.confirmOk.addEventListener('click', () => closeConfirm(true))
  els.confirmCancel.addEventListener('click', () => closeConfirm(false))
  els.confirmBackdrop.addEventListener('click', (e) => {
    if (e.target === els.confirmBackdrop) closeConfirm(false)
  })

  els.btnClearChecks.addEventListener('click', () => {
    clearTodayChecks()
  })
  els.btnClearDemo.addEventListener('click', () => {
    clearDemo()
  })

  els.btnAddFocus.addEventListener('click', () => {
    showError(els.focusError, '')
    if (focusItems.length >= 3) {
      showError(els.focusError, '今日焦点最多 3 条。请先删除或改掉一条。')
      return
    }
    editingFocusId = null
    els.editText.value = ''
    setMustToggle(false)
    if (typeof els.editDialog.showModal === 'function') {
      els.editDialog.showModal()
    } else {
      els.editDialog.setAttribute('open', '')
    }
    els.editText.focus()
  })

  els.editMust.addEventListener('click', () => {
    const on = els.editMust.getAttribute('aria-pressed') !== 'true'
    setMustToggle(on)
  })

  els.editCancel.addEventListener('click', () => closeEditDialog())
  els.editForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const text = els.editText.value.trim()
    const must = els.editMust.getAttribute('aria-pressed') === 'true'
    if (!text) {
      showError(els.focusError, '焦点内容不能为空')
      return
    }
    if (editingFocusId) {
      const item = focusItems.find((f) => f.id === editingFocusId)
      if (item) {
        item.text = text
        item.must = must
      }
    } else {
      if (focusItems.length >= 3) {
        showError(els.focusError, '今日焦点最多 3 条')
        closeEditDialog()
        return
      }
      focusItems.push({
        id: uid(),
        text,
        must,
        done: false,
      })
    }
    persistFocus()
    closeEditDialog()
    showError(els.focusError, '')
    renderAll()
  })

  els.todoForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const text = els.todoInput.value.trim()
    if (!text) {
      showError(els.todoError, '请输入待办内容')
      return
    }
    todos.push({ id: uid(), text, done: false, createdAt: Date.now() })
    els.todoInput.value = ''
    showError(els.todoError, '')
    persistTodos()
    renderAll()
  })

  document.querySelectorAll('.filter-row .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      todoFilter = chip.getAttribute('data-filter') || 'all'
      saveText(KEYS.todoFilter, todoFilter)
      renderTodos()
    })
  })

  els.notes.addEventListener('input', () => {
    notesText = els.notes.value
    renderStats()
    scheduleNotesSave()
  })

  els.laterForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const text = els.laterInput.value.trim()
    if (!text) {
      showError(els.laterError, '请输入链接或一句话')
      return
    }
    laterItems.push({ id: uid(), text, done: false, createdAt: Date.now() })
    els.laterInput.value = ''
    showError(els.laterError, '')
    persistLater()
    renderAll()
  })

  els.pomoStart.addEventListener('click', startPomo)
  els.pomoPause.addEventListener('click', pausePomo)
  els.pomoReset.addEventListener('click', resetPomo)

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && pomoRunning) tickPomo()
  })
}

async function consumeSharedInbound() {
  if (typeof sepzok === 'undefined' || !sepzok.share) return
  try {
    const share = await sepzok.share.consume()
    if (!share) return
    const chunks = []
    if (share.text) chunks.push(share.text)
    if (share.url && share.url !== share.text) chunks.push(share.url)
    if (share.image && share.image.dataUrl) {
      chunks.push(`[分享图片 ${share.image.mimeType || 'image'}]`)
      try {
        localStorage.setItem(PREFIX + 'last-share-image', share.image.dataUrl)
      } catch {
        /* quota */
      }
      laterItems.unshift({
        id: uid(),
        text: `分享图片（${share.image.mimeType || 'image'}）`,
        done: false,
        createdAt: Date.now(),
      })
      persistLater()
    }
    if (chunks.length) {
      const block = chunks.join('\n')
      notesText = notesText ? `${notesText}\n\n${block}` : block
      saveText(KEYS.notes, notesText)
      saveText(KEYS.notesSavedAt, String(Date.now()))
    }
    renderAll()
  } catch {
    /* ignore */
  }
}

function init() {
  installKeyboardAssist()
  els.todayDate.textContent = formatDateLabel()
  loadState()
  bindEvents()
  renderAll()
  publishListPreview()
  void consumeSharedInbound()
}

init()
