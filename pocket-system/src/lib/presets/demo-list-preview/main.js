/**
 * 首页摘要 — sepzok.listPreview.set / clear
 * storage: sepzap-demo-list-preview-
 */
var PREFIX = 'sepzap-demo-list-preview-'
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
function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function cleanLine(text) {
  return String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

var line = byId('line')
line.value = loadJSON(KEYS.draft, line.value) || line.value
line.addEventListener('input', function () { saveJSON(KEYS.draft, line.value) })

var pill = byId('cap-pill')
if (!hasListPreview()) {
  showBanner('当前写不到应用列表这一行。用安装版打开，并先添加到应用库。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  showBanner('添加到应用库后，到「应用」列表看这一行。只从内置打开，列表里不会出现这一行。')
  pill.textContent = '可写'
  pill.classList.add('is-ok')
}

byId('btn-set').addEventListener('click', function () {
  var text = cleanLine(line.value)
  saveJSON(KEYS.draft, line.value)
  if (!text) {
    toast('先写一句', 'error')
    return
  }
  if (!hasListPreview()) {
    toast('当前写不到应用列表这一行', 'error')
    return
  }
  sepzok.listPreview.set({ text: text, at: Date.now() }).then(function () {
    byId('out').textContent = '已写：' + text
    toast('已写到应用列表', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '写入失败', 'error')
  })
})

byId('btn-clear').addEventListener('click', function () {
  if (!hasListPreview() || typeof sepzok.listPreview.clear !== 'function') {
    toast('当前清不掉这一行', 'error')
    return
  }
  sepzok.listPreview.clear().then(function () {
    byId('out').textContent = '已清除。应用列表这一行会回到应用简介。'
    toast('已清除', 'ok')
  }).catch(function (err) {
    toast((err && err.message) || '清除失败', 'error')
  })
})
