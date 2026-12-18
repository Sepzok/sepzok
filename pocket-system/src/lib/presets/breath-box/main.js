/**
 * 呼吸方 — Still Water · pocket-breath-box-*
 */
const PREFIX = 'pocket-breath-box-'
const KEYS = { settings: PREFIX + 'settings', cycles: PREFIX + 'cycles' }
const PHASES = [
  { id: 'in', label: '吸', grow: true },
  { id: 'hold-in', label: '停', grow: null },
  { id: 'out', label: '呼', grow: false },
  { id: 'hold-out', label: '停', grow: null },
]

function byId(id) { return document.getElementById(id) }

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false
  el.textContent = msg
  el.classList.add('is-on')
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
    const sec = Number(o && o.seconds)
    return { seconds: Number.isFinite(sec) && sec >= 3 && sec <= 8 ? Math.round(sec) : 4 }
  } catch {
    showToast('本地数据读取失败')
    return { seconds: 4 }
  }
}
function saveSettings(s) {
  try { localStorage.setItem(KEYS.settings, JSON.stringify(s)); return true }
  catch { showToast('本地保存失败，空间可能已满'); return false }
}
function loadCycles() {
  try {
    const raw = localStorage.getItem(KEYS.cycles)
    const o = raw ? JSON.parse(raw) : {}
    return o && typeof o === 'object' ? o : {}
  } catch { return {} }
}
function saveCycles(map) {
  try {
    localStorage.setItem(KEYS.cycles, JSON.stringify(map))
    publishListPreview()
    return true
  } catch { showToast('本地保存失败，空间可能已满'); return false }
}

function installViewport() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    root.style.setProperty('--vvh', (vv ? vv.height : window.innerHeight) + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.addEventListener('resize', apply)
}

installViewport()

let settings = loadSettings()
let cycles = loadCycles()
let phaseIndex = 0
let remain = settings.seconds
let total = settings.seconds
let running = false
let lastTick = 0
let raf = 0

function todayCount() { return Number(cycles[dayKey(new Date())]) || 0 }

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function publishListPreview() {
  if (!hasListPreview()) return
  sepzok.listPreview.set({ text: '今日 ' + todayCount() + ' 轮呼吸' }).catch(function () {})
}

function boxT() {
  const p = PHASES[phaseIndex]
  const progress = total ? 1 - remain / total : 1
  if (p.grow === true) return progress
  if (p.grow === false) return 1 - progress
  return p.id === 'hold-in' ? 1 : 0
}

function render() {
  const p = PHASES[phaseIndex]
  const box = byId('box')
  box.dataset.phase = p.id
  box.style.setProperty('--box-t', String(boxT()))
  byId('phase-label').textContent = p.label
  byId('remain').textContent = String(Math.max(1, Math.ceil(remain)))
  byId('today-stat').textContent = '今日 ' + todayCount() + ' 轮'
  byId('sec-val').textContent = String(settings.seconds)
  byId('btn-toggle').textContent = running ? '暂停' : (phaseIndex || remain < total ? '继续' : '开始')
  byId('hint').textContent = running
    ? (p.id === 'in' ? '鼻吸，方块涨开。' : p.id === 'out' ? '口呼，方块收回。' : '停住，不要憋得发紧。')
    : '按下开始，跟着方块涨落。'
}

function completeCycle() {
  const key = dayKey(new Date())
  cycles[key] = todayCount() + 1
  saveCycles(cycles)
  showToast('完成一轮 · 今日 ' + todayCount() + ' 轮')
}

function nextPhase() {
  phaseIndex = (phaseIndex + 1) % PHASES.length
  if (phaseIndex === 0) completeCycle()
  total = settings.seconds
  remain = total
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
    nextPhase()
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

function bump(delta) {
  if (running) { showToast('先暂停再改秒数'); return }
  settings.seconds = Math.min(8, Math.max(3, settings.seconds + delta))
  if (!saveSettings(settings)) return
  total = settings.seconds
  remain = settings.seconds
  render()
}

byId('btn-toggle').addEventListener('click', () => { if (running) pause(); else start() })
byId('sec-minus').addEventListener('click', () => bump(-1))
byId('sec-plus').addEventListener('click', () => bump(1))
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) lastTick = 0
})

render()
publishListPreview()
