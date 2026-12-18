/**
 * 工位拉伸 — Linen Moss · pocket-stretch-desk-*
 */
const PREFIX = 'pocket-stretch-desk-'
const KEYS = { circuits: PREFIX + 'circuits' }
const HOLD = 20
const MOVES = [
  { id: 'neck', name: '颈侧伸展', copy: '坐直，耳向一侧肩靠近，停住。换边再做一遍。不要硬扳。' },
  { id: 'shoulder', name: '肩绕环', copy: '双肩缓慢向前绕几圈，再向后绕。幅度以舒服为准。' },
  { id: 'wrist', name: '手腕伸展', copy: '手臂前伸，另一手轻轻压手掌。换手。写字或打字后很合适。' },
  { id: 'chest', name: '扩胸开肩', copy: '双手在椅后轻轻撑住，胸口微微打开。肩往下沉。' },
  { id: 'twist', name: '坐姿转体', copy: '握住椅背，上身慢慢转向一侧，停住。左右各做。' },
  { id: 'ankle', name: '踝绕环', copy: '脚离地，脚踝慢慢画圈。左右各一轮。适合久坐后。' },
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

function loadCircuits() {
  try {
    const raw = localStorage.getItem(KEYS.circuits)
    const o = raw ? JSON.parse(raw) : {}
    return o && typeof o === 'object' ? o : {}
  } catch {
    showToast('本地数据读取失败')
    return {}
  }
}
function saveCircuits(map) {
  try {
    localStorage.setItem(KEYS.circuits, JSON.stringify(map))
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

let circuits = loadCircuits()
let index = 0
let remain = HOLD
let running = false
let lastTick = 0
let raf = 0
/** @type {boolean[]} */
let done = MOVES.map(() => false)

function todayCount() { return Number(circuits[dayKey(new Date())]) || 0 }

function hasListPreview() {
  return typeof sepzok !== 'undefined' && sepzok.listPreview && typeof sepzok.listPreview.set === 'function'
}
function publishListPreview() {
  if (!hasListPreview()) return
  sepzok.listPreview.set({ text: '今日 ' + todayCount() + ' 轮拉伸' }).catch(function () {})
}

function render() {
  const m = MOVES[index]
  byId('diagram').dataset.move = m.id
  byId('step').textContent = (index + 1) + ' / ' + MOVES.length
  byId('move-name').textContent = m.name
  byId('copy').textContent = m.copy
  byId('clock').textContent = String(Math.max(0, Math.ceil(remain)))
  byId('today-stat').textContent = '今日 ' + todayCount() + ' 轮'
  byId('btn-toggle').textContent = running ? '暂停' : (remain < HOLD ? '继续' : '开始')
  const roster = byId('roster')
  roster.textContent = ''
  MOVES.forEach((mv, i) => {
    const li = document.createElement('li')
    li.className = 'roster-item' + (i === index ? ' is-on' : '') + (done[i] ? ' is-done' : '')
    const n = document.createElement('span')
    n.className = 'rn'
    n.textContent = String(i + 1)
    const t = document.createElement('span')
    t.className = 'rt'
    t.textContent = mv.name
    const s = document.createElement('span')
    s.className = 'rs'
    s.textContent = done[i] ? '做过' : (i === index ? '这一式' : '20 秒')
    li.appendChild(n)
    li.appendChild(t)
    li.appendChild(s)
    roster.appendChild(li)
  })
}

function completeCircuit() {
  const key = dayKey(new Date())
  circuits[key] = todayCount() + 1
  saveCircuits(circuits)
  showToast('一轮做完 · 今日 ' + todayCount() + ' 轮')
  done = MOVES.map(() => false)
}

function finishMove() {
  done[index] = true
  if (index === MOVES.length - 1) {
    if (done.every(Boolean)) completeCircuit()
    index = 0
    remain = HOLD
    running = false
    if (raf) cancelAnimationFrame(raf)
    render()
    return
  }
  index += 1
  remain = HOLD
  lastTick = 0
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
    finishMove()
    if (running) raf = requestAnimationFrame(loop)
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
byId('btn-next').addEventListener('click', () => {
  done[index] = true
  if (index === MOVES.length - 1) {
    if (done.every(Boolean)) completeCircuit()
    index = 0
  } else {
    index += 1
  }
  remain = HOLD
  lastTick = 0
  render()
  showToast('下一式 · ' + MOVES[index].name)
})
byId('btn-skip').addEventListener('click', () => {
  const name = MOVES[index].name
  done[index] = false
  if (index === MOVES.length - 1) {
    showToast('跳过 ' + name + ' · 本轮不计完整')
    done = MOVES.map(() => false)
    index = 0
  } else {
    index += 1
    showToast('跳过 ' + name)
  }
  remain = HOLD
  lastTick = 0
  render()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) lastTick = 0
})

render()
publishListPreview()
