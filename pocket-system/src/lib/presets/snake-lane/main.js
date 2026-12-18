/**
 * 贪吃蛇 — 网格蛇，撞墙或咬到自己出局（不穿墙）
 * pocket-snake-lane-*
 */
const PREFIX = 'pocket-snake-lane-'
const KEYS = { best: PREFIX + 'best' }
const N = 15
const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
}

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

function keyOf(x, y) { return x + ',' + y }

let snake = []
let dir = DIRS.right
let queued = null
let food = { x: 0, y: 0 }
let score = 0
let best = loadBest()
let over = false
let tickId = 0
let eaten = 0
let started = false

function speedMs() {
  return Math.max(90, 200 - Math.floor(eaten / 3) * 8)
}

function occupied() {
  const set = new Set()
  snake.forEach((p) => set.add(keyOf(p.x, p.y)))
  return set
}

function placeFood() {
  const used = occupied()
  const empty = []
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!used.has(keyOf(x, y))) empty.push({ x, y })
    }
  }
  if (!empty.length) {
    endGame('铺满了')
    return
  }
  food = empty[Math.floor(Math.random() * empty.length)]
}

function render() {
  const field = byId('field')
  field.textContent = ''
  const body = occupied()
  const head = snake[0]
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const cell = document.createElement('div')
      cell.className = 'cell'
      if (head && head.x === x && head.y === y) cell.classList.add('head')
      else if (body.has(keyOf(x, y))) cell.classList.add('snake')
      else if (food.x === x && food.y === y) cell.classList.add('food')
      field.appendChild(cell)
    }
  }
  byId('score').textContent = String(score)
  byId('best').textContent = String(best)
  if (!over) {
    byId('status').textContent = started
      ? '滑动或用方向钮 · 撞墙或咬到自己即止'
      : '点方向或在格子上滑动，再开始走'
  }
}

function endGame(reason) {
  over = true
  if (tickId) clearInterval(tickId)
  tickId = 0
  if (score > best) { best = score; saveBest(best) }
  byId('over-title').textContent = reason
  byId('over-lead').textContent = '本局 ' + score + ' 分 · 最高 ' + best
  byId('overlay').hidden = false
  byId('status').textContent = reason
  render()
  showToast(reason + ' · ' + score)
}

function step() {
  if (over) return
  if (queued) {
    dir = queued
    queued = null
  }
  const head = snake[0]
  const nx = head.x + dir.x
  const ny = head.y + dir.y
  if (nx < 0 || ny < 0 || nx >= N || ny >= N) {
    endGame('撞墙了')
    return
  }
  const tail = snake[snake.length - 1]
  const eating = nx === food.x && ny === food.y
  const hitSelf = snake.some((p, i) => {
    if (p.x !== nx || p.y !== ny) return false
    if (!eating && i === snake.length - 1 && tail.x === nx && tail.y === ny) return false
    return true
  })
  if (hitSelf) {
    endGame('咬到自己了')
    return
  }
  snake.unshift({ x: nx, y: ny })
  if (eating) {
    score += 1
    eaten += 1
    if (score > best) { best = score; saveBest(best) }
    placeFood()
    restartTick()
  } else {
    snake.pop()
  }
  render()
}

function restartTick() {
  if (tickId) clearInterval(tickId)
  tickId = over ? 0 : setInterval(step, speedMs())
}

function setDir(name) {
  if (over) return
  const next = DIRS[name]
  const cur = queued || dir
  if (next.x + cur.x === 0 && next.y + cur.y === 0) return
  queued = next
  if (!started) {
    started = true
    restartTick()
    byId('status').textContent = '滑动或用方向钮 · 撞墙或咬到自己即止'
  }
}

function newGame(silent) {
  const mid = Math.floor(N / 2)
  snake = [{ x: mid, y: mid }, { x: mid - 1, y: mid }, { x: mid - 2, y: mid }]
  dir = DIRS.right
  queued = null
  score = 0
  eaten = 0
  over = false
  started = false
  byId('overlay').hidden = true
  placeFood()
  if (tickId) { clearInterval(tickId); tickId = 0 }
  render()
  if (silent !== true) showToast('新局')
}

installViewport()
byId('btn-left').addEventListener('click', () => setDir('left'))
byId('btn-right').addEventListener('click', () => setDir('right'))
byId('btn-up').addEventListener('click', () => setDir('up'))
byId('btn-down').addEventListener('click', () => setDir('down'))
byId('btn-new').addEventListener('click', newGame)
byId('btn-over-new').addEventListener('click', newGame)

const field = byId('field')
let swipe = null
field.addEventListener('pointerdown', (e) => {
  swipe = { x: e.clientX, y: e.clientY }
  field.setPointerCapture(e.pointerId)
})
field.addEventListener('pointerup', (e) => {
  if (!swipe) return
  const dx = e.clientX - swipe.x
  const dy = e.clientY - swipe.y
  swipe = null
  if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return
  if (Math.abs(dx) > Math.abs(dy)) setDir(dx > 0 ? 'right' : 'left')
  else setDir(dy > 0 ? 'down' : 'up')
})

window.addEventListener('keydown', (e) => {
  const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
  if (!map[e.key]) return
  e.preventDefault()
  setDir(map[e.key])
})

newGame(true)
