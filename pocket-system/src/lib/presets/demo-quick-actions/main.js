/**
 * 首页快捷操作 — sepzok.quickAction.consume
 * storage: sepzap-demo-quick-actions-
 */
var PREFIX = 'sepzap-demo-quick-actions-'
var KEYS = { note: PREFIX + 'note' }

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2400)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasQuick() {
  return typeof sepzok !== 'undefined' && sepzok.quickAction && typeof sepzok.quickAction.consume === 'function'
}

var note = byId('note')
note.value = loadJSON(KEYS.note, '') || ''
note.addEventListener('input', function () { saveJSON(KEYS.note, note.value) })
byId('btn-save').addEventListener('click', function () {
  saveJSON(KEYS.note, note.value)
  toast('已记下', 'ok')
})

var pill = byId('cap-pill')
if (!hasQuick()) {
  showBanner('当前环境无法读取应用列表操作。用安装版打开，并先添加到应用库。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可接收'
  pill.classList.add('is-ok')
  sepzok.quickAction.consume().then(function (pending) {
    if (!pending || !pending.id) {
      showBanner('是直接打开的。添加到应用库后，到「应用」列表点「操作」再进来。')
      byId('out').textContent = '没有点应用列表操作。上次记下的：' + (note.value || '还没有。')
      return
    }
    if (pending.id === 'write') {
      byId('out').textContent = '从「写一句」进来。'
      note.focus()
      toast('可以写了', 'ok')
      return
    }
    if (pending.id === 'last') {
      byId('out').textContent = note.value ? ('上次记下：' + note.value) : '还没有记下的句子。'
      toast('已带上上次', 'ok')
      return
    }
    byId('out').textContent = '收到操作：' + pending.id
  }).catch(function () {
    showBanner('读取应用列表操作失败。')
  })
}
