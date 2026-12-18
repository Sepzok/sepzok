/**
 * 居中弹层 — overlay-modal-center
 * storage: sepzap-demo-overlay-modal-
 */
var PREFIX = 'sepzap-demo-overlay-modal-'
var KEYS = { seen: PREFIX + 'seen' }

function byId(id) { return document.getElementById(id) }
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err')
  if (kind === 'ok') el.classList.add('is-ok')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2200)
}

function closeStart() {
  byId('start').hidden = true
  byId('score').textContent = '已开始。再点下方可重新打开面板。'
  try { localStorage.setItem(KEYS.seen, '1') } catch (e) {}
  toast('已开始', 'ok')
}

byId('btn-go').addEventListener('click', closeStart)
byId('btn-again').addEventListener('click', function () {
  byId('start').hidden = false
})
