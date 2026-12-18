/**
 * 中英互译 — sepzok.translate
 * storage: sepzap-demo-translate-
 */
var PREFIX = 'sepzap-demo-translate-'
var KEYS = { draft: PREFIX + 'draft', dir: PREFIX + 'dir' }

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
function hasTranslate() {
  return typeof sepzok !== 'undefined' && typeof sepzok.translate === 'function'
}

var dir = loadJSON(KEYS.dir, { from: 'auto', to: 'en' })
var src = byId('src')
src.value = loadJSON(KEYS.draft, src.value) || src.value
document.querySelectorAll('#dir-row .chip').forEach(function (btn) {
  btn.classList.toggle(
    'is-active',
    btn.getAttribute('data-from') === dir.from && btn.getAttribute('data-to') === dir.to,
  )
})
var pill = byId('cap-pill')
if (!hasTranslate()) {
  showBanner('当前环境还不能翻译。用安装版打开，或先登录线上服务。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可翻译'
  pill.classList.add('is-ok')
}

byId('dir-row').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip')
  if (!btn) return
  dir = {
    from: btn.getAttribute('data-from') || 'auto',
    to: btn.getAttribute('data-to') || 'en',
  }
  saveJSON(KEYS.dir, dir)
  document.querySelectorAll('#dir-row .chip').forEach(function (c) {
    c.classList.toggle('is-active', c === btn)
  })
})
src.addEventListener('input', function () { saveJSON(KEYS.draft, src.value) })

byId('btn-go').addEventListener('click', function () {
  var text = src.value.trim()
  if (!text) { toast('先写要译的字', 'error'); return }
  saveJSON(KEYS.draft, src.value)
  if (!hasTranslate()) {
    toast('当前环境还不能翻译', 'error')
    return
  }
  var btn = byId('btn-go')
  btn.disabled = true
  toast('正在译…', 'busy')
  sepzok.translate({ text: text, from: dir.from, to: dir.to }).then(function (result) {
    var out = result && typeof result.text === 'string' ? result.text.trim() : ''
    if (!out) throw new Error('翻译失败，请再试一次。')
    byId('out').textContent = out
    toast('已译好', 'ok')
  }).catch(function (err) {
    byId('out').textContent = '翻译失败。'
    toast((err && err.message) || '翻译失败，请再试一次。', 'error')
  }).then(function () {
    btn.disabled = false
  })
})
