/**
 * 扫码打开 — sepzok.scan.consume + acceptScan prefixes demosc:
 * storage: sepzap-demo-scan-dispatch-
 */
var PREFIX = 'sepzap-demo-scan-dispatch-'
var KEYS = { last: PREFIX + 'last' }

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
  } catch (e) { return false }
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
function hasScan() {
  return typeof sepzok !== 'undefined' && sepzok.scan && typeof sepzok.scan.consume === 'function'
}

var field = byId('scan-payload')
field.value = loadJSON(KEYS.last, '') || ''
field.addEventListener('input', function () { saveJSON(KEYS.last, field.value) })

var pill = byId('cap-pill')
if (!hasScan()) {
  showBanner('当前环境无法读取扫码。用安装版打开，再回首页扫 demosc: 开头的码。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可接收'
  pill.classList.add('is-ok')
  sepzok.scan.consume().then(function (pending) {
    if (!pending || !pending.rawValue) {
      showBanner('不是扫码进来的。先打开本页一次，再回首页扫 demosc:你好。')
      return
    }
    field.value = pending.rawValue
    saveJSON(KEYS.last, pending.rawValue)
    toast('已带上扫到的内容', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '读码失败', 'error')
  })
}
