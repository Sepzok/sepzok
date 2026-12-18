/**
 * 首页小组件 — set_meta homeWidget + widget.html
 * storage: sepzap-demo-home-widget-
 */
var PREFIX = 'sepzap-demo-home-widget-'
var KEYS = { count: PREFIX + 'count', day: PREFIX + 'day' }

function byId(id) { return document.getElementById(id) }
function todayKey() {
  var d = new Date()
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
}
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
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
function readCount() {
  var day = loadJSON(KEYS.day, '')
  var n = loadJSON(KEYS.count, 0)
  if (day !== todayKey()) return 0
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
}
function writeCount(n) {
  saveJSON(KEYS.day, todayKey())
  saveJSON(KEYS.count, n)
}
function paint(n) {
  byId('count').textContent = String(n)
  byId('note').textContent = n > 0 ? ('今天已记 ' + n + ' 次') : '还没有记过'
}

var count = readCount()
paint(count)

var pill = byId('cap-pill')
showBanner('加到应用库后，回首页看这张卡片。')
pill.textContent = '可计数'
pill.classList.add('is-ok')

byId('btn-plus').addEventListener('click', function () {
  count += 1
  writeCount(count)
  paint(count)
  toast('已加上', 'ok')
})
byId('btn-reset').addEventListener('click', function () {
  count = 0
  writeCount(count)
  paint(count)
  toast('已清零', 'ok')
})
