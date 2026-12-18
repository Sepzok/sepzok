/**
 * 节奏点 — Concert Ivory · pocket-piano-tap-*
 */
const PREFIX = 'pocket-piano-tap-'
const KEYS = { best: PREFIX + 'best' }
const LANES = 4
const SEED = 20260815
const FALL_MS = 1500
const CHART_MS = 30000
const HIT_GOOD = 140
const HIT_PERFECT = 70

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

function loadBest() {
  try { return Number(localStorage.getItem(KEYS.best)) || 0 }
  catch { showToast('本地数据读取失败'); return 0 }
}
function saveBest(n) {
  try { localStorage.setItem(KEYS.best, String(n)); return true }
  catch { showToast('本地保存失败'); return false }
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

function mulberry32(a) {
  return function () {
    a |= 0
    a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

function makeChart(seed) {
  const rng = mulberry32(seed)
  /** @type {{ t: number, lane: number, state: string, el: HTMLElement | null }[]} */
  const notes = []
  let t = 900
  let lastLane = 0
  while (t < CHART_MS) {
    let lane = Math.floor(rng() * LANES)
    if (lane === lastLane && rng() < 0.45) lane = (lane + 1 + Math.floor(rng() * 3)) % LANES
    notes.push({ t, lane, state: 'live', el: null })
    lastLane = lane
    t += 380 + rng() * 420
    if (rng() < 0.18 && t < CHART_MS) {
      const other = (lane + 1 + Math.floor(rng() * 3)) % LANES
      notes.push({ t, lane: other, state: 'live', el: null })
    }
  }
  notes.sort((a, b) => a.t - b.t)
  return notes
}

installViewport()

let best = loadBest()
let score = 0
let combo = 0
let misses = 0
let phase = 'idle'
let notes = []
let startAt = 0
let raf = 0
const laneEls = []

function setPhase(name) {
  phase = name
  byId('app').dataset.phase = name
}

function hud() {
  byId('score').textContent = String(score)
  byId('combo').textContent = String(combo)
  byId('best').textContent = String(best)
}

function buildLanes() {
  const host = byId('lanes')
  host.textContent = ''
  laneEls.length = 0
  for (let i = 0; i < LANES; i++) {
    const lane = document.createElement('div')
    lane.className = 'lane'
    host.appendChild(lane)
    laneEls.push(lane)
  }
}

function noteY(now, note, hitY) {
  const age = now - (startAt + note.t - FALL_MS)
  return (age / FALL_MS) * hitY
}

function flashKey(lane, kind) {
  const btn = document.querySelector('.key[data-lane="' + lane + '"]')
  if (!btn) return
  btn.classList.remove('is-good', 'is-bad', 'is-down')
  btn.classList.add(kind === 'good' ? 'is-good' : 'is-bad', 'is-down')
  window.setTimeout(() => btn.classList.remove('is-good', 'is-bad', 'is-down'), 140)
}

function hitNote(note, quality) {
  note.state = 'hit'
  if (note.el) note.el.classList.add('is-hit')
  combo += 1
  const mult = 1 + Math.floor(combo / 8)
  const base = quality === 'perfect' ? 100 : 60
  score += base * mult
  byId('status').textContent = (quality === 'perfect' ? '准确' : '赶上') + ' · 连击 ' + combo
  hud()
}

function missNote(note) {
  if (note.state !== 'live') return
  note.state = 'miss'
  if (note.el) note.el.classList.add('is-miss')
  combo = 0
  misses += 1
  byId('status').textContent = '错过'
  hud()
}

function tapLane(lane) {
  if (phase !== 'play') return
  const now = performance.now()
  let bestNote = null
  let bestAbs = HIT_GOOD + 1
  notes.forEach((note) => {
    if (note.lane !== lane || note.state !== 'live') return
    const hitAt = startAt + note.t
    const abs = Math.abs(now - hitAt)
    if (abs < bestAbs) { bestAbs = abs; bestNote = note }
  })
  if (!bestNote) {
    flashKey(lane, 'bad')
    return
  }
  if (bestAbs <= HIT_PERFECT) {
    hitNote(bestNote, 'perfect')
    flashKey(lane, 'good')
  } else if (bestAbs <= HIT_GOOD) {
    hitNote(bestNote, 'good')
    flashKey(lane, 'good')
  } else {
    flashKey(lane, 'bad')
  }
}

function finish() {
  if (phase !== 'play') return
  setPhase('done')
  if (raf) cancelAnimationFrame(raf)
  raf = 0
  if (score > best) {
    best = score
    saveBest(best)
  }
  hud()
  byId('overlay-kicker').textContent = '谱面结束'
  byId('overlay-title').textContent = '分 ' + score + ' · 错过 ' + misses
  byId('btn-start').textContent = '再来'
  byId('status').textContent = '可再来一局'
  showToast('结束 · ' + score)
}

function frame(now) {
  if (phase !== 'play') return
  const hitLine = byId('hit-line')
  const hitY = hitLine.offsetTop
  const travel = FALL_MS
  notes.forEach((note) => {
    const spawnAt = startAt + note.t - travel
    if (now < spawnAt) return
    if (!note.el && note.state === 'live') {
      const el = document.createElement('div')
      el.className = 'note'
      laneEls[note.lane].appendChild(el)
      note.el = el
    }
    if (note.el) {
      const y = noteY(now, note, hitY)
      note.el.style.transform = 'translateY(' + Math.round(y - 11) + 'px)'
    }
    if (note.state === 'live' && now > startAt + note.t + HIT_GOOD) missNote(note)
  })
  const lastT = notes.length ? notes[notes.length - 1].t : 0
  const allDone = notes.every((n) => n.state !== 'live')
  if (now > startAt + lastT + 700 && allDone) {
    finish()
    return
  }
  raf = requestAnimationFrame(frame)
}

function start() {
  if (raf) cancelAnimationFrame(raf)
  notes.forEach((n) => { if (n.el) n.el.remove() })
  notes = makeChart(SEED)
  score = 0
  combo = 0
  misses = 0
  buildLanes()
  hud()
  setPhase('play')
  startAt = performance.now() + 200
  byId('status').textContent = '墨条落到细线时点对应键'
  raf = requestAnimationFrame(frame)
}

byId('btn-start').addEventListener('click', start)
byId('keys').addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('.key')
  if (!btn) return
  e.preventDefault()
  tapLane(Number(btn.getAttribute('data-lane')))
})

window.addEventListener('keydown', (e) => {
  const map = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3 }
  if (map[e.code] == null) return
  e.preventDefault()
  if (phase !== 'play') {
    if (e.code === 'Space' || e.code === 'Enter') start()
    return
  }
  tapLane(map[e.code])
})

buildLanes()
hud()
setPhase('idle')
