/**
 * 待办库 — publish rpc on My service, KV key `todos`, share sepzok-cloud-todo:v1
 */
var STORE_APP_ID = 'pocket.cloud-todo-store'
var TODOS_KEY = 'todos'
var PREFIX = 'sepzok-cloud-todo-store-'
var KEYS = { fnId: PREFIX + 'fnId', backendId: PREFIX + 'backendId' }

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

function encodeShare(fnId, label) {
  return (
    'sepzok-cloud-todo:v1:' +
    JSON.stringify({
      sepzokCloudTodo: 'v1',
      fnId: fnId,
      label: label || '待办库',
    })
  )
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

async function ensureFn(backendId) {
  var existingId = localStorage.getItem(KEYS.fnId) || ''
  if (existingId) {
    try {
      await sepzok.cloud.fn.invoke({
        fnId: existingId,
        backendId: backendId,
        kvGet: TODOS_KEY,
      })
      return existingId
    } catch (e) {
      /* republish */
    }
  }
  var published = await sepzok.cloud.fn.publish({
    name: '待办库',
    kind: 'rpc',
    appId: STORE_APP_ID,
    backendId: backendId,
    ownerInvoke: false,
  })
  var fnId = published && published.id
  if (!fnId) throw new Error('发布待办函数失败')
  localStorage.setItem(KEYS.fnId, fnId)
  localStorage.setItem(KEYS.backendId, backendId)
  return fnId
}

async function loadTodos(fnId, backendId) {
  var out = await sepzok.cloud.fn.invoke({
    fnId: fnId,
    backendId: backendId,
    kvGet: TODOS_KEY,
  })
  var kv = out && out.result && out.result.kv
  var value = kv && typeof kv === 'object' && !Array.isArray(kv) ? kv.value : null
  if (Array.isArray(kv)) {
    var hit = kv.find(function (row) { return row && row.key === TODOS_KEY })
    value = hit ? hit.value : null
  }
  if (!Array.isArray(value)) return []
  return value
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
    li.setAttribute('data-testid', 'cloud-todo-store-item')
    var check = document.createElement('button')
    check.type = 'button'
    check.className = 'todo-check'
    check.textContent = item.done ? '✓' : ''
    check.setAttribute('aria-label', item.done ? '标为未完成' : '标为完成')
    check.onclick = function () {
      void toggleTodo(index)
    }
    var text = document.createElement('span')
    text.className = 'todo-text'
    text.textContent = item.text || ''
    li.appendChild(check)
    li.appendChild(text)
    ul.appendChild(li)
  })
}

var state = { fnId: '', backendId: '', todos: [] }

async function refresh() {
  state.todos = await loadTodos(state.fnId, state.backendId)
  renderTodos(state.todos)
  byId('share-text').textContent = encodeShare(state.fnId, '待办库')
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

async function boot() {
  var pill = byId('cap-pill')
  if (!hasFn()) {
    showBanner('当前环境无云函数桥，请在随造里打开')
    pill.textContent = '不可用'
    pill.classList.add('is-err')
    return
  }
  if (!sepzok.cloud.getApiBase()) {
    showBanner('请先认领一台常开的随造，应用库在那台设备上')
    pill.textContent = '未登录'
    pill.classList.add('is-err')
    return
  }
  try {
    var backend = await pickSelfhostBackend()
    state.backendId = backend.id
    state.fnId = await ensureFn(backend.id)
    await refresh()
    showBanner('')
    pill.textContent = '已连接'
    pill.classList.add('is-ok')
    toast('待办库已就绪', 'ok')
  } catch (err) {
    showBanner(String(err && err.message ? err.message : err))
    pill.textContent = '失败'
    pill.classList.add('is-err')
  }
}

byId('btn-add').onclick = function () {
  void (async function () {
    var text = String(byId('todo-input').value || '').trim()
    if (!text) {
      toast('请先填写待办', 'error')
      return
    }
    if (!state.fnId) {
      toast('还没连上我的服务', 'error')
      return
    }
    try {
      var next = state.todos.concat([{ text: text, done: false, at: Date.now() }])
      await saveTodos(state.fnId, state.backendId, next)
      byId('todo-input').value = ''
      state.todos = next
      renderTodos(next)
      toast('已添加', 'ok')
    } catch (err) {
      toast(String(err && err.message ? err.message : err), 'error')
    }
  })()
}

byId('btn-refresh').onclick = function () {
  void refresh().then(function () { toast('已刷新', 'ok') }).catch(function (err) {
    toast(String(err && err.message ? err.message : err), 'error')
  })
}

byId('btn-copy-share').onclick = function () {
  var text = byId('share-text').textContent || ''
  if (!text || text === '—') {
    toast('还没有可分享的内容', 'error')
    return
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(function () {
      toast('已复制分享文本', 'ok')
    }).catch(function () {
      toast('复制失败', 'error')
    })
    return
  }
  toast('请长按上方文本复制', 'error')
}

void boot()
