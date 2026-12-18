/**
 * 今日步数 — builtin demo: sepzok.activity.getSteps
 * storage: sepzap-demo-activity-steps-
 */
var PREFIX = 'sepzap-demo-activity-steps-'
var KEYS = { last: PREFIX + 'last' }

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

function hasSepzokActivity() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.activity &&
    typeof sepzok.activity.getSteps === 'function'
  )
}

function formatSteps(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—'
  return String(Math.max(0, Math.floor(n)))
}

function reasonText(reason) {
  if (reason === 'preview') return '网页上看不到步数，用安装版应用才能记'
  if (reason === 'unsupported') return '这台设备没有计步器'
  if (reason === 'permission') return '需要身体活动权限，再点一次'
  if (reason === 'warming') return '计步器还在准备，再点一次'
  return reason ? String(reason) : '读取失败'
}

function paint(today, session, boot, note) {
  byId('today-steps').textContent = formatSteps(today && today.steps)
  byId('session-steps').textContent = formatSteps(session && session.steps)
  byId('boot-steps').textContent = formatSteps(boot && boot.steps)
  var noteEl = byId('today-note')
  if (today && today.ok) {
    noteEl.textContent = today.completeDay ? '从今天零点起算' : '从打开起算'
  } else {
    noteEl.textContent = note || '还没读取'
  }
}

async function readRange(range) {
  var result = await sepzok.activity.getSteps({ range: range })
  if (!result || !result.ok) {
    return { ok: false, reason: (result && result.reason) || 'unsupported' }
  }
  return result
}

async function readAll() {
  if (!hasSepzokActivity()) {
    showBanner('网页上看不到步数，用安装版应用才能记。')
    toast('网页上看不到步数，用安装版应用才能记', 'error')
    return
  }
  var btn = byId('btn-read')
  btn.disabled = true
  toast('正在读取…', 'busy')
  try {
    var today = await readRange('today')
    if (!today.ok) {
      paint(null, null, null, reasonText(today.reason))
      toast(reasonText(today.reason), today.reason === 'warming' ? 'busy' : 'error')
      return
    }
    var session = await readRange('session')
    var boot = await readRange('boot')
    paint(today, session.ok ? session : null, boot.ok ? boot : null)
    saveJSON(KEYS.last, {
      today: today.steps,
      session: session.ok ? session.steps : null,
      boot: boot.ok ? boot.steps : null,
      completeDay: !!today.completeDay,
      at: Date.now(),
    })
    toast('已更新', 'ok')
  } finally {
    btn.disabled = false
  }
}

var last = loadJSON(KEYS.last, null)
if (hasSepzokActivity() && last && typeof last.today === 'number') {
  paint(
    { ok: true, steps: last.today, completeDay: !!last.completeDay },
    typeof last.session === 'number' ? { ok: true, steps: last.session } : null,
    typeof last.boot === 'number' ? { ok: true, steps: last.boot } : null,
  )
}

var pill = byId('cap-pill')
if (!hasSepzokActivity()) {
  showBanner('网页上看不到步数，用安装版应用才能记。')
  pill.textContent = '网页上看不到'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可读取'
  pill.classList.add('is-ok')
  if (typeof sepzok.activity.getCapabilities === 'function') {
    sepzok.activity.getCapabilities().then(function (caps) {
      if (!caps) return
      if (!caps.steps) {
        pill.textContent = '无计步器'
        pill.classList.remove('is-ok')
        pill.classList.add('is-err')
        showBanner('这台设备没有计步器。')
        return
      }
      if (caps.permission === 'denied') {
        pill.textContent = '未授权'
        pill.classList.remove('is-ok')
        pill.classList.add('is-err')
      } else {
        pill.textContent = '可读取'
      }
    }).catch(function () {})
  }
}

byId('btn-read').addEventListener('click', function () {
  readAll().catch(function (err) {
    toast((err && err.message) || String(err), 'error')
  })
})
