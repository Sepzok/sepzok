/**
 * 调用记一条 — builtin invoke: sepzok.capability.invoke oneshot
 * target: pkg:demo-action-provide / write
 * storage: sepzap-demo-action-invoke-
 */
var PREFIX = 'sepzap-demo-action-invoke-'
var KEYS = { text: PREFIX + 'text' }
var TARGET = { connectionId: 'pkg:demo-action-provide', capability: 'write' }

function byId(id) {
  return document.getElementById(id)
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

function hasInvoke() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.capability &&
    typeof sepzok.capability.invoke === 'function'
  )
}

function nextStepForError(err) {
  var raw = String((err && (err.message || err.code)) || err || '')
  var lower = raw.toLowerCase()
  if (/denied|grant|permission|权限|未授权/.test(lower)) {
    return '先允许调用「记一条」。'
  }
  if (/not.?found|missing|unavailable|unknown|找不到|未安装|没有/.test(lower)) {
    return '先把「记一条」加到应用库，并允许调用。'
  }
  return raw || '发送失败。'
}

function setRoute(ok, lead) {
  var pill = byId('cap-pill')
  var card = byId('route-card')
  byId('route-lead').textContent = lead
  if (ok) {
    if (pill) {
      pill.hidden = false
      pill.textContent = '可送达'
      pill.classList.add('is-ok')
      pill.classList.remove('is-err')
    }
    card.classList.add('is-ready')
    card.classList.remove('is-blocked')
  } else {
    if (pill) {
      pill.hidden = false
      pill.textContent = '未就绪'
      pill.classList.add('is-err')
      pill.classList.remove('is-ok')
    }
    card.classList.add('is-blocked')
    card.classList.remove('is-ready')
  }
}

function lookUpRoute() {
  if (!hasInvoke()) {
    showBanner('当前环境送不到其它应用。用安装版打开。')
    setRoute(false, '用安装版打开后，再把「记一条」加到应用库。')
    return Promise.resolve(false)
  }
  var list = sepzok.capability.listCapabilities
  if (typeof list !== 'function') {
    setRoute(true, '写好后点送到记一条。')
    return Promise.resolve(true)
  }
  return list().then(function (caps) {
    var rows = Array.isArray(caps) ? caps : caps && caps.capabilities
    if (!Array.isArray(rows)) rows = []
    var hit = rows.some(function (row) {
      var id = row && (row.connectionId || row.id || '')
      var name = row && (row.name || row.capability || '')
      return id === TARGET.connectionId && (!name || name === TARGET.capability)
    })
    if (hit) {
      setRoute(true, '写好后点送到记一条。对方会打开并收下这一句。')
      return true
    }
    setRoute(false, '先把「记一条」加到应用库，并允许调用。')
    return false
  }).catch(function () {
    setRoute(true, '写好后点送到记一条。')
    return true
  })
}

function watchRoute() {
  var tries = 0
  function tick() {
    lookUpRoute().then(function (ok) {
      if (ok || tries >= 24) return
      tries += 1
      setTimeout(tick, 400)
    })
  }
  tick()
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') lookUpRoute()
  })
}

async function send() {
  var text = String(byId('text').value || '').trim()
  saveJSON(KEYS.text, byId('text').value)
  if (!text) {
    toast('先写一句', 'error')
    return
  }
  if (!hasInvoke()) {
    showBanner('当前环境送不到其它应用。用安装版打开。')
    byId('out').textContent = '当前环境送不到其它应用。'
    return
  }
  byId('btn-send').disabled = true
  byId('out').textContent = '正在送出…'
  try {
    await sepzok.capability.invoke(TARGET.connectionId, TARGET.capability, {
      text: text,
    })
    byId('out').textContent = '已送到记一条。'
    toast('已送出', 'ok')
  } catch (err) {
    var next = nextStepForError(err)
    byId('out').textContent = next
    toast(next, 'error')
  } finally {
    byId('btn-send').disabled = false
  }
}

var text = byId('text')
text.value = loadJSON(KEYS.text, '') || ''
text.addEventListener('input', function () {
  saveJSON(KEYS.text, text.value)
})
byId('btn-send').addEventListener('click', send)
watchRoute()
