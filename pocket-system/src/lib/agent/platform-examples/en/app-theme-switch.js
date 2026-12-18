/**
 * Sepzok platform example: in-app light / dark / follow-system theme
 * Source of truth for Agent tool read_platform_example id=app-theme-switch
 *
 * Use for tools / forms / lists that should switch color. Games may keep a
 * fixed dark stage. Persist with a prefixed localStorage key (see
 * local-storage-prefix). Host set_meta themeColor is the open-time status bar;
 * this snippet paints the page and meta theme-color at runtime.
 *
 * Modes: light · dark · system (matchMedia prefers-color-scheme).
 */

var THEME_KEY = 'pocket-theme-switch-mode'
var LIGHT_BG = '#f4f6fa'
var DARK_BG = '#14201a'

function readMode() {
  try {
    var raw = localStorage.getItem(THEME_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch (e) {}
  return 'system'
}

function resolvedScheme(mode) {
  if (mode === 'light' || mode === 'dark') return mode
  var dark =
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-color-scheme: dark)').matches
  return dark ? 'dark' : 'light'
}

function applyTheme(mode) {
  var scheme = resolvedScheme(mode)
  var bg = scheme === 'dark' ? DARK_BG : LIGHT_BG
  document.documentElement.dataset.theme = scheme
  document.documentElement.style.colorScheme = scheme
  document.body.style.background = bg
  var meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', bg)
}

function setMode(mode) {
  try {
    localStorage.setItem(THEME_KEY, mode)
  } catch (e) {}
  applyTheme(mode)
}

function mountThemeSwitch(root) {
  var mode = readMode()
  root.innerHTML = ''
  ;['light', 'dark', 'system'].forEach(function (id) {
    var btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = id === 'light' ? 'Light' : id === 'dark' ? 'Dark' : 'Follow system'
    btn.addEventListener('click', function () {
      setMode(id)
    })
    root.appendChild(btn)
  })
  applyTheme(mode)
}

var app = document.getElementById('app')
if (app) mountThemeSwitch(app)
