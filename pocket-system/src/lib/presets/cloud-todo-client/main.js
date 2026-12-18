/**
 * 待办客户端 — bind sepzok-cloud-todo:v1 share, read/write same KV on My service
 */
var TODOS_KEY = 'todos'
var PREFIX = 'sepzok-cloud-todo-client-'
var KEYS = { fnId: PREFIX + 'fnId', label: PREFIX + 'label', backendId: PREFIX + 'backendId' }
var SHARE_PREFIX = 'sepzok-cloud-todo:v1:'

function byId(id) { return document.getElementById(id) }

function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  if (kind === 'error') el.classList.add('is-err')
  if (msg) setTimeout(function () { el.hidden = true }, 2800)
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasFn() {
  return typeof sepzok !== 'undefined' && sepzok.cloud && sepzok.cloud.fn
}

function parseShare(raw) {
  var text = String(raw || '').trim()
  var jsonText = text
  if (text.indexOf(SHARE_PREFIX) === 0) jsonText = text.slice(SHARE_PREFIX.length)
  else if (text.charAt(0) !== '{') throw new Error('看不出这是待办库分享文本')
  var o = JSON.parse(jsonText)
  if (o.sepzokCloudTodo !== 'v1') throw new Error('分享文本版本不对')
  var fnId = String(o.fnId || '').trim()
  if (!/^fn_[A-Za-z0-9_-]{8,40}$/.test(fnId)) throw new Error('分享文本里没有有效的函数 id')
  return {
    fnId: fnId,
    label: typeof o.label === 'string' ? o.label.trim().slice(0, 40) : '',
  }
}

async function pickSelfhostBackend() {
  var rows = await sepzok.cloud.fn.listBackends()
  if (!Array.isArray(rows)) rows = []
  var signed = rows.filter(function (r) {
    return r && r.signedIn && r.kind !== 'official'
  })
  if (!signed.length) {
    throw new Error('请先认领一台常开的随造，应用库在那台设备上')
  }
  return signed[0]
}

async function loadTodos(fnId, backendId) {
  var out = await sepzok.cloud.fn.invoke({
    fnId: fnId,
    backendId: backendId,
    kvGet: TODOS_KEY,
  })
  var kv = out && out.result && out.result.kv
  var value = null
  if (Array.isArray(kv)) {
    var hit = kv.find(function (row) { return row && row.key === TODOS_KEY })
    value = hit ? hit.value : null
  } else if (kv && typeof kv === 'object') {
    value = kv.value
  }
  return Array.isArray(value) ? value : []
}

async function saveTodos(fnId, backendId, list) {
  await sepzok.cloud.fn.invoke({
    fnId: fnId,
    backendId: backendId,
    kvPut: { key: TODOS_KEY, value: list },
  })
}

function renderTodos(list) {
  var ul = byId('todo-list')
  var empty = byId('todo-empty')
  ul.textContent = ''
  if (!list.length) {
    ul.hidden = true
    empty.hidden = false
    return
  }
  ul.hidden = false
  empty.hidden = true
  list.forEach(function (item, index) {
    var li = document.createElement('li')
    li.className = 'todo-item' + (item.done ? ' is-done' : '')
    li.setAttribute('data-testid', 'cloud-todo-client-item')
    var check = document.createElement('button')
    check.type = 'button'
    check.className = 'todo-check'
    check.textContent = item.done ? '✓' : ''
    check.onclick = function () { void toggleTodo(index) }
    var text = document.createElement('span')
    text.className = 'todo-text'
    text.textContent = item.text || ''
    li.appendChild(check)
    li.appendChild(text)
    ul.appendChild(li)
  })
}

var state = { fnId: '', backendId: '', label: '', todos: [] }

function showList() {
  byId('bind-stage').hidden = true
  byId('list-stage').hidden = false
  byId('list-title').textContent = state.label || '云端待办'
  byId('cap-pill').textContent = '已绑定'
  byId('cap-pill').classList.add('is-ok')
  byId('cap-pill').classList.remove('is-err')
}

function showBind() {
  byId('bind-stage').hidden = false
  byId('list-stage').hidden = true
  byId('cap-pill').textContent = '未绑定'
  byId('cap-pill').classList.remove('is-ok')
}

async function toggleTodo(index) {
  var next = state.todos.slice()
  if (!next[index]) return
  next[index] = {
    text: next[index].text,
    done: !next[index].done,
    at: next[index].at || Date.now(),
  }
  await saveTodos(state.fnId, state.backendId, next)
  state.todos = next
  renderTodos(next)
}

async function bindFromText(raw) {
  if (!hasFn()) throw new Error('当前环境无云函数桥，请在随造里打开')
  if (!sepzok.cloud.getApiBase()) {
    throw new Error('请先认领一台常开的随造，应用库在那台设备上')
  }
  var share = parseShare(raw)
  var backend = await pickSelfhostBackend()
  state.fnId = share.fnId
  state.label = share.label
  state.backendId = backend.id
  state.todos = await loadTodos(state.fnId, state.backendId)
  localStorage.setItem(KEYS.fnId, state.fnId)
  localStorage.setItem(KEYS.label, state.label || '')
  localStorage.setItem(KEYS.backendId, state.backendId)
  renderTodos(state.todos)
  showList()
  showBanner('')
  toast('已加载待办', 'ok')
}

async function consumePendingScan() {
  if (typeof sepzok === 'undefined' || !sepzok.scan || typeof sepzok.scan.consume !== 'function') {
    return
  }
  try {
    var pending = await sepzok.scan.consume()
    var raw = pending && (pending.rawValue || pending.value || pending)
    if (typeof raw === 'string' && raw.indexOf(SHARE_PREFIX) === 0) {
      byId('share-input').value = raw
      await bindFromText(raw)
    }
  } catch (e) {
    /* ignore */
  }
}

async function boot() {
  if (!hasFn()) {
    showBanner('当前环境无云函数桥，请在随造里打开')
    byId('cap-pill').classList.add('is-err')
    return
  }
  var saved = localStorage.getItem(KEYS.fnId) || ''
  if (saved) {
    byId('share-input').value = SHARE_PREFIX + JSON.stringify({
      sepzokCloudTodo: 'v1',
      fnId: saved,
      label: localStorage.getItem(KEYS.label) || '',
    })
    try {
      await bindFromText(byId('share-input').value)
      return
    } catch (err) {
      showBanner(String(err && err.message ? err.message : err))
      showBind()
    }
  }
  await consumePendingScan()
}

byId('btn-bind').onclick = function () {
  void bindFromText(byId('share-input').value).catch(function (err) {
    showBanner(String(err && err.message ? err.message : err))
    toast(String(err && err.message ? err.message : err), 'error')
  })
}

byId('btn-refresh').onclick = function () {
  void (async function () {
    state.todos = await loadTodos(state.fnId, state.backendId)
    renderTodos(state.todos)
    toast('已刷新', 'ok')
  })().catch(function (err) {
    toast(String(err && err.message ? err.message : err), 'error')
  })
}

byId('btn-rebind').onclick = function () {
  localStorage.removeItem(KEYS.fnId)
  localStorage.removeItem(KEYS.label)
  localStorage.removeItem(KEYS.backendId)
  showBind()
}

void boot()
