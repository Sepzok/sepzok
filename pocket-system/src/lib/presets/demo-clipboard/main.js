/**
 * 剪贴板 — sepzok.clipboard.write / read
 * storage: sepzap-demo-clipboard-
 */
var PREFIX = 'sepzap-demo-clipboard-'
var KEYS = { draft: PREFIX + 'draft' }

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
function hasWrite() {
  return typeof sepzok !== 'undefined' && sepzok.clipboard && typeof sepzok.clipboard.write === 'function'
}
function hasRead() {
  return typeof sepzok !== 'undefined' && sepzok.clipboard && typeof sepzok.clipboard.read === 'function'
}

var src = byId('src')
src.value = loadJSON(KEYS.draft, src.value) || src.value
src.addEventListener('input', function () { saveJSON(KEYS.draft, src.value) })

var pill = byId('cap-pill')
if (!hasWrite() && !hasRead()) {
  showBanner('当前无法读取剪贴板。用安装版打开再试。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可读写'
  pill.classList.add('is-ok')
}

byId('btn-copy').addEventListener('click', function () {
  var text = src.value
  saveJSON(KEYS.draft, text)
  var run = hasWrite()
    ? sepzok.clipboard.write({ text: text })
    : navigator.clipboard && navigator.clipboard.writeText
      ? navigator.clipboard.writeText(text)
      : Promise.reject(new Error('当前环境无法复制'))
  run.then(function () {
    toast('已复制', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '复制失败', 'error')
  })
})

byId('btn-paste').addEventListener('click', function () {
  var run = hasRead()
    ? sepzok.clipboard.read().then(function (result) {
      return result && typeof result.text === 'string' ? result.text : ''
    })
    : navigator.clipboard && navigator.clipboard.readText
      ? navigator.clipboard.readText()
      : Promise.reject(new Error('当前环境无法读取剪贴板'))
  run.then(function (text) {
    byId('out').textContent = text || '剪贴板是空的。'
    toast(text ? '已读到' : '剪贴板是空的', text ? 'ok' : 'busy')
  }).catch(function (err) {
    toast((err && err.message) || '读取失败', 'error')
  })
})
