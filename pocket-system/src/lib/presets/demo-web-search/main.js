/**
 * 联网搜索 — sepzok.web.search
 * storage: sepzap-demo-web-search-
 */
var PREFIX = 'sepzap-demo-web-search-'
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
function hasWeb() {
  return typeof sepzok !== 'undefined' && sepzok.web && typeof sepzok.web.search === 'function'
}
function failText(err) {
  var raw = err && err.message ? String(err.message) : String(err || '')
  var lower = raw.toLowerCase()
  if (/login|sign.?in|未登录|登录/.test(raw) || /unauthorized|401/.test(lower)) {
    return '还不能搜。先登录线上服务，并允许搜索。'
  }
  if (/forbid|denied|not allowed|未授权|没允许|权限/.test(raw)) {
    return '还不能搜。先登录线上服务，并允许搜索。'
  }
  if (/no.?bridge|未注入|无联网|当前无/.test(raw)) {
    return '还不能搜。先登录线上服务，并允许搜索。'
  }
  return raw || '没搜到。先登录线上服务，并允许搜索。'
}

var query = byId('query')
query.value = loadJSON(KEYS.draft, query.value) || query.value
query.addEventListener('input', function () { saveJSON(KEYS.draft, query.value) })

var pill = byId('cap-pill')
if (!hasWeb()) {
  showBanner('还不能搜。先登录线上服务，并允许搜索。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  showBanner('')
  pill.textContent = '可搜索'
  pill.classList.add('is-ok')
}

byId('btn-search').addEventListener('click', function () {
  var q = String(query.value || '').trim()
  saveJSON(KEYS.draft, query.value)
  var out = byId('out')
  if (!q) {
    toast('先写关键词', 'error')
    return
  }
  if (!hasWeb()) {
    out.textContent = '还不能搜。先登录线上服务，并允许搜索。'
    toast('还不能搜', 'error')
    return
  }
  out.textContent = '搜索中…'
  toast('搜索中…', 'busy')
  sepzok.web.search({ query: q, count: 8 }).then(function (data) {
    var results = (data && data.results) || []
    out.textContent = ''
    if (!results.length) {
      out.textContent = '没有搜到。再换个说法，或确认已登录并允许搜索。'
      toast('没有搜到', 'busy')
      return
    }
    for (var i = 0; i < results.length; i++) {
      var r = results[i]
      var a = document.createElement('a')
      a.href = r.url || '#'
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = r.title || r.url || '无标题'
      var p = document.createElement('p')
      p.textContent = r.snippet || ''
      out.appendChild(a)
      out.appendChild(p)
    }
    toast('已搜到', 'ok')
  }).catch(function (err) {
    out.textContent = failText(err)
    toast('还不能搜', 'error')
  })
})
