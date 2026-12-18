/**
 * 应用内换色 — app-theme-switch
 * storage: sepzap-demo-app-theme-mode
 */
var THEME_KEY = 'pocket-demo-app-theme-mode'

function byId(id) { return document.getElementById(id) }
var toastTimer = null
function toast(msg) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 1800)
}

function readMode() {
  try {
    var raw = localStorage.getItem(THEME_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch (e) {}
  return 'system'
}
function resolvedScheme(mode) {
  if (mode === 'light' || mode === 'dark') return mode
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}
function applyTheme(mode) {
  var scheme = resolvedScheme(mode)
  document.documentElement.dataset.theme = scheme
  document.documentElement.style.colorScheme = scheme
  var meta = document.querySelector('meta[name="theme-color"]')
  var bg = scheme === 'dark' ? '#14201a' : '#f4f6fa'
  if (meta) meta.setAttribute('content', bg)
  var labels = { light: '浅色', dark: '深色', system: '跟随系统' }
  byId('cap-pill').textContent = labels[mode] || mode
  byId('hint').textContent = '当前按「' + labels[mode] + '」显示为' + (scheme === 'dark' ? '深色' : '浅色') + '。'
  document.querySelectorAll('#modes .chip').forEach(function (btn) {
    btn.classList.toggle('is-active', btn.getAttribute('data-mode') === mode)
  })
}

var mode = readMode()
applyTheme(mode)
byId('modes').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip')
  if (!btn) return
  mode = btn.getAttribute('data-mode') || 'system'
  try { localStorage.setItem(THEME_KEY, mode) } catch (err) {}
  applyTheme(mode)
  toast('已换')
})
if (typeof matchMedia === 'function') {
  var mq = matchMedia('(prefers-color-scheme: dark)')
  var onChange = function () {
    if (readMode() === 'system') applyTheme('system')
  }
  if (mq.addEventListener) mq.addEventListener('change', onChange)
  else if (mq.addListener) mq.addListener(onChange)
}
