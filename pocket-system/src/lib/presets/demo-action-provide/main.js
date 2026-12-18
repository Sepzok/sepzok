/**
 * 记一条 — builtin provide: sepzok.quickAction.consume
 * storage: sepzap-demo-action-provide-
 */
var PREFIX = 'sepzap-demo-action-provide-'
var KEYS = { note: PREFIX + 'note', log: PREFIX + 'log' }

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

function hasQuick() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.quickAction &&
    typeof sepzok.quickAction.consume === 'function'
  )
}

function formatWhen(ts) {
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch (e) {
    return ''
  }
}

function renderLog(list) {
  var ul = byId('log')
  var empty = byId('log-empty')
  if (!ul) return
  ul.textContent = ''
  if (!list || !list.length) {
    ul.hidden = true
    if (empty) empty.hidden = false
    return
  }
  ul.hidden = false
  if (empty) empty.hidden = true
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li')
    li.className = 'slip'
    var strong = document.createElement('strong')
    strong.textContent = item.text || '（空）'
    var span = document.createElement('span')
    span.textContent = (item.from === 'invoke' ? '其它应用送来' : '本页记下') +
      (item.at ? ' · ' + formatWhen(item.at) : '')
    li.appendChild(strong)
    li.appendChild(span)
    ul.appendChild(li)
  })
}

function pushLog(text, from) {
  var list = loadJSON(KEYS.log, [])
  if (!Array.isArray(list)) list = []
  list.push({ text: text, from: from, at: Date.now() })
  if (list.length > 20) list = list.slice(-20)
  saveJSON(KEYS.log, list)
  renderLog(list)
}

function saveNote(from) {
  var text = String(byId('note').value || '').trim()
  saveJSON(KEYS.note, byId('note').value)
  if (!text) {
    toast('先写一句', 'error')
    return false
  }
  pushLog(text, from)
  toast(from === 'invoke' ? '已收下' : '已记下', 'ok')
  return true
}

var note = byId('note')
note.value = loadJSON(KEYS.note, '') || ''
note.addEventListener('input', function () {
  saveJSON(KEYS.note, note.value)
})
byId('btn-save').addEventListener('click', function () {
  saveNote('local')
})
renderLog(loadJSON(KEYS.log, []))

var pill = byId('cap-pill')
if (!hasQuick()) {
  showBanner('当前环境无法读取发来的句子。用安装版打开。')
  if (pill) {
    pill.hidden = false
    pill.textContent = '未就绪'
    pill.classList.add('is-err')
  }
} else {
  if (pill) pill.hidden = true
  sepzok.quickAction.consume().then(function (pending) {
    if (!pending || !pending.id) return
    if (pending.id !== 'write') {
      byId('out').hidden = false
      byId('out').textContent = '收到动作：' + pending.id
      return
    }
    var text =
      pending.arguments && typeof pending.arguments.text === 'string'
        ? pending.arguments.text.trim()
        : ''
    if (text) note.value = text
    saveJSON(KEYS.note, note.value)
    byId('out').hidden = false
    byId('out').textContent = text
      ? ('其它应用送来：' + text)
      : '其它应用打开了记一条，还没有带句子。'
    note.focus()
    if (text) saveNote('invoke')
    else toast('可以写了', 'ok')
  }).catch(function () {
    showBanner('读取送来的句子失败。')
  })
}
