import{n as e}from"./rolldown-runtime-BWaJ3C7D.js";var t;function n(){return(n=e((()=>{t=`/**
 * 一颗番茄 — Pomodoro Paper · pocket-focus-timer-*
 */
const PREFIX = 'pocket-focus-timer-'
const KEYS = { settings: PREFIX + 'settings', tomatoes: PREFIX + 'tomatoes' }

function byId(id) { return document.getElementById(id) }
let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2200)
}
function dayKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}
function loadSettings() {
  try {
    const raw = localStorage.getItem(KEYS.settings)
    const o = raw ? JSON.parse(raw) : null
    const focus = Number(o && o.focus)
    const rest = Number(o && o.rest)
    return {
      focus: Number.isFinite(focus) && focus >= 5 && focus <= 60 ? focus : 25,
      rest: Number.isFinite(rest) && rest >= 3 && rest <= 30 ? rest : 5,
    }
  } catch { showToast('本地数据读取失败'); return { focus: 25, rest: 5 } }
}
function saveSettings(s) {
  try { localStorage.setItem(KEYS.settings, JSON.stringify(s)); return true }
  catch { showToast('本地保存失败'); return false }
}
function loadTomatoes() {
  try {
    const raw = localStorage.getItem(KEYS.tomatoes)
    const o = raw ? JSON.parse(raw) : {}
    return o && typeof o === 'object' ? o : {}
  } catch { return {} }
}
function saveTomatoes(map) {
  try {
    localStorage.setItem(KEYS.tomatoes, JSON.stringify(map))
    publishListPreview()
    return true
  } catch { showToast('本地保存失败'); return false }
}

let settings = loadSettings()
let tomatoes = loadTomatoes()
let phase = 'focus'
let remain = settings.focus * 60
let total = remain
let running = false
let lastTick = 0
let raf = 0

function todayCount() { return Number(tomatoes[dayKey(new Date())]) || 0 }

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function formatListPreview() {
  return '今日 ' + todayCount() + ' 颗番茄'
}
function publishListPreview() {
  if (!hasListPreview()) return
  sepzok.listPreview.set({ text: formatListPreview() }).catch(function () {})
}
function pad(n) { return String(n).padStart(2, '0') }
function fmt(sec) {
  const s = Math.max(0, Math.ceil(sec))
  return pad(Math.floor(s / 60)) + ':' + pad(s % 60)
}

function render() {
  byId('clock').textContent = fmt(remain)
  byId('phase-label').textContent = phase === 'focus' ? '专注' : '休息'
  byId('app').querySelector('.dial').setAttribute('data-phase', phase)
  byId('ring-fill').style.width = (total ? (1 - remain / total) * 100 : 0) + '%'
  byId('today-stat').textContent = '今日 ' + todayCount() + ' 颗'
  byId('focus-val').textContent = String(settings.focus)
  byId('break-val').textContent = String(settings.rest)
  byId('btn-toggle').textContent = running ? '暂停' : (remain < total ? '继续' : '开始')
  byId('hint').textContent = running
    ? (phase === 'focus' ? '这一轮只做一件事。' : '起来走两步，别刷手机。')
    : '按下开始，这一轮只做一件事。'
}

function applyPhase(next) {
  phase = next
  total = (phase === 'focus' ? settings.focus : settings.rest) * 60
  remain = total
}

function completePhase() {
  running = false
  if (phase === 'focus') {
    const key = dayKey(new Date())
    tomatoes[key] = todayCount() + 1
    saveTomatoes(tomatoes)
    showToast('一颗番茄收下了')
    applyPhase('break')
  } else {
    showToast('休息结束，下一颗')
    applyPhase('focus')
  }
  render()
}

function loop(ts) {
  if (!running) return
  if (!lastTick) lastTick = ts
  const dt = Math.min(0.25, (ts - lastTick) / 1000)
  lastTick = ts
  remain -= dt
  if (remain <= 0) {
    remain = 0
    render()
    completePhase()
    return
  }
  render()
  raf = requestAnimationFrame(loop)
}

function start() {
  running = true
  lastTick = 0
  raf = requestAnimationFrame(loop)
  render()
}
function pause() {
  running = false
  if (raf) cancelAnimationFrame(raf)
  render()
}

byId('btn-toggle').addEventListener('click', () => { if (running) pause(); else start() })
byId('btn-reset').addEventListener('click', () => {
  pause()
  applyPhase(phase)
  showToast('这一轮已重来')
  render()
})
function bump(key, delta, min, max) {
  if (running) { showToast('先暂停再改时长'); return }
  settings[key] = Math.min(max, Math.max(min, settings[key] + delta))
  saveSettings(settings)
  applyPhase(phase)
  render()
}
byId('focus-minus').addEventListener('click', () => bump('focus', -5, 5, 60))
byId('focus-plus').addEventListener('click', () => bump('focus', 5, 5, 60))
byId('break-minus').addEventListener('click', () => bump('rest', -1, 3, 30))
byId('break-plus').addEventListener('click', () => bump('rest', 1, 3, 30))
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) lastTick = 0
})
applyPhase('focus')
render()
publishListPreview()
`})))()}n();export{t as default};