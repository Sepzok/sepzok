/**
 * 已配对连接 — sepzok.connections.list
 * storage: sepzap-demo-connections-
 */
var PREFIX = 'sepzap-demo-connections-'
var KEYS = { last: PREFIX + 'last' }

function byId(id) { return document.getElementById(id) }
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) { return false }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasConnections() {
  return typeof sepzok !== 'undefined' && sepzok.connections && typeof sepzok.connections.list === 'function'
}

var pill = byId('cap-pill')
if (!hasConnections()) {
  showBanner('当前看不到已配对的连接。用安装版打开，并先登录。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  showBanner('')
  pill.textContent = '可查看'
  pill.classList.add('is-ok')
}

function emptyText() {
  return '还没有可接着用的连接。到「口信」扫一次登录码。'
}

function lineOf(item) {
  var label = (item && (item.label || item.id)) || '未命名'
  var kind = item && item.kind ? String(item.kind) : ''
  return kind ? label + ' · ' + kind : label
}

byId('btn-list').addEventListener('click', function () {
  var out = byId('out')
  if (!hasConnections()) {
    out.textContent = '当前看不到已配对的连接。用安装版打开，并先登录。'
    toast('看不到连接', 'error')
    return
  }
  sepzok.connections.list().then(function (listed) {
    var items = (listed && listed.items) || []
    if (!items.length) {
      out.textContent = emptyText()
      saveJSON(KEYS.last, { count: 0, at: Date.now() })
      toast('还没有连接', 'busy')
      return
    }
    var lines = items.map(lineOf)
    out.textContent = '已配对 ' + lines.length + ' 条：\n' + lines.join('\n')
    saveJSON(KEYS.last, { count: lines.length, at: Date.now() })
    toast('已列出', 'ok')
  }).catch(function (err) {
    out.textContent = (err && err.message) || emptyText()
    toast('列举失败', 'error')
  })
})
