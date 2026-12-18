/**
 * 会话数据 — builtin demo: sepzok.session
 * storage: sepzap-demo-session-data-（本演示不落会话正文，只记本地草稿标题）
 */
var PREFIX = 'sepzap-demo-session-data-'
var KEYS = { draft: PREFIX + 'draft' }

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
  if (msg) toastTimer = setTimeout(function () {
    el.hidden = true
  }, 2800)
}

function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function hasSession() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.session &&
    typeof sepzok.session.open === 'function' &&
    typeof sepzok.session.search === 'function' &&
    typeof sepzok.session.create === 'function'
  )
}

var opened = false
var draft = byId('note-name')
draft.value = loadJSON(KEYS.draft, '') || ''
draft.addEventListener('input', function () {
  saveJSON(KEYS.draft, draft.value)
})

var pill = byId('cap-pill')
if (!hasSession()) {
  showBanner('当前没有会话数据桥。用安装版或已接会话数据的宿主再试。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可打开'
  pill.classList.add('is-ok')
}

function setOpened(next, meta) {
  opened = !!next
  byId('btn-open').disabled = opened
  byId('btn-close').disabled = !opened
  byId('btn-list').disabled = !opened
  byId('btn-create').disabled = !opened
  var el = byId('space-meta')
  if (!opened) {
    el.textContent = '还没有打开。'
    return
  }
  var parts = []
  if (meta && meta.deviceName) parts.push('设备「' + meta.deviceName + '」')
  if (meta && meta.spaceName) parts.push('空间「' + meta.spaceName + '」')
  if (meta && meta.write) parts.push('可修改')
  else parts.push('只读')
  el.textContent = parts.join(' · ') || '已打开。'
}

function noteRows(rows) {
  if (rows && Array.isArray(rows.records)) return rows.records
  if (rows && Array.isArray(rows.items)) return rows.items
  if (Array.isArray(rows)) return rows
  return []
}

function renderNotes(rows, preferName) {
  var list = byId('note-list')
  list.innerHTML = ''
  var items = noteRows(rows).slice()
  // Newest writes tend to land at the end of search pages; show latest first.
  items.reverse()
  var want = preferName ? String(preferName) : ''
  if (want) {
    var idx = -1
    for (var i = 0; i < items.length; i += 1) {
      var row = items[i]
      var vals =
        row && row.values && typeof row.values === 'object' ? row.values : row
      var label =
        (vals && (vals.name || vals.title || vals.subject)) ||
        (row && row.name) ||
        ''
      if (String(label) === want) {
        idx = i
        break
      }
    }
    // Pin only when search actually returned the row — never invent a fake line.
    if (idx > 0) {
      var hit = items.splice(idx, 1)[0]
      items.unshift(hit)
    }
  }
  if (!items.length) {
    var empty = document.createElement('li')
    empty.className = 'empty'
    empty.textContent = '这一空间还没有笔记。'
    list.appendChild(empty)
    return
  }
  items.slice(0, 40).forEach(function (row) {
    var li = document.createElement('li')
    var vals = row && row.values && typeof row.values === 'object' ? row.values : row
    var name =
      (vals && (vals.name || vals.title || vals.subject)) ||
      (row && (row.name || row.id)) ||
      '（无标题）'
    li.textContent = String(name)
    list.appendChild(li)
  })
  list.scrollTop = 0
}

byId('btn-open').addEventListener('click', function () {
  if (!hasSession()) {
    toast('当前无法打开会话数据', 'error')
    return
  }
  toast('正在打开…')
  sepzok.session
    .open({})
    .then(function (res) {
      if (!res || res.ok === false) {
        throw new Error('打开会话数据失败')
      }
      setOpened(true, res)
      toast('已打开', 'ok')
    })
    .catch(function (err) {
      setOpened(false)
      toast((err && err.message) || '打开失败', 'error')
    })
})

byId('btn-close').addEventListener('click', function () {
  if (!hasSession()) return
  sepzok.session
    .close()
    .catch(function () {})
    .then(function () {
      setOpened(false)
      renderNotes([])
      byId('note-list').innerHTML =
        '<li class="empty">打开空间后再列出。</li>'
      toast('已关闭', 'ok')
    })
})

byId('btn-list').addEventListener('click', function () {
  if (!hasSession() || !opened) {
    toast('请先打开空间', 'error')
    return
  }
  toast('正在列出…')
  sepzok.session
    .search({ model: 'note.note', limit: 40 })
    .then(function (rows) {
      renderNotes(rows)
      var total =
        rows && typeof rows.total === 'number'
          ? rows.total
          : noteRows(rows).length
      toast('共 ' + total + ' 条', 'ok')
    })
    .catch(function (err) {
      toast((err && err.message) || '列出失败', 'error')
    })
})

byId('btn-create').addEventListener('click', function () {
  if (!hasSession() || !opened) {
    toast('请先打开空间', 'error')
    return
  }
  var name = String(draft.value || '').trim()
  if (!name) {
    toast('先写一个标题', 'error')
    return
  }
  saveJSON(KEYS.draft, name)
  toast('正在写入…')
  sepzok.session
    .create({ model: 'note.note', values: { name: name } })
    .then(function () {
      toast('已写入', 'ok')
      return sepzok.session.search({ model: 'note.note', limit: 40 })
    })
    .then(function (rows) {
      if (!rows) return
      renderNotes(rows, name)
      var found = noteRows(rows).some(function (row) {
        var vals =
          row && row.values && typeof row.values === 'object' ? row.values : row
        var label =
          (vals && (vals.name || vals.title || vals.subject)) ||
          (row && row.name) ||
          ''
        return String(label) === name
      })
      if (!found) {
        toast('已写入，但列表里还没有这条', 'error')
      }
    })
    .catch(function (err) {
      toast((err && err.message) || '写入失败', 'error')
    })
})
