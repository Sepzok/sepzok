/**
 * 五字猜 — 四字成语 / 五次机会 · pocket-word-guess-*
 */
const PREFIX = 'pocket-word-guess-'
const KEYS = { stats: PREFIX + 'stats' }
const ANSWERS = [
  '画龙点睛', '守株待兔', '亡羊补牢', '掩耳盗铃', '井底之蛙',
  '对牛弹琴', '狐假虎威', '滥竽充数', '买椟还珠', '刻舟求剑',
  '拔苗助长', '叶公好龙', '自相矛盾', '朝三暮四', '杞人忧天',
  '杯弓蛇影', '打草惊蛇', '走马观花', '开门见山', '一箭双雕',
]
const POOL = ANSWERS.join('')

function byId(id) { return document.getElementById(id) }
let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2200)
}
function loadStats() {
  try {
    const raw = localStorage.getItem(KEYS.stats)
    const o = raw ? JSON.parse(raw) : null
    return { wins: Number(o && o.wins) || 0, played: Number(o && o.played) || 0 }
  } catch { showToast('本地数据读取失败'); return { wins: 0, played: 0 } }
}
function saveStats(s) {
  try { localStorage.setItem(KEYS.stats, JSON.stringify(s)); return true }
  catch { showToast('本地保存失败'); return false }
}

function uniqueChars(answer) {
  const set = new Set(answer.split(''))
  for (const ch of POOL) {
    if (set.size >= 16) break
    set.add(ch)
  }
  const list = [...set]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = list[i]; list[i] = list[j]; list[j] = t
  }
  return list
}

function scoreGuess(guess, answer) {
  const res = Array(4).fill('miss')
  const remain = answer.split('')
  for (let i = 0; i < 4; i++) {
    if (guess[i] === answer[i]) { res[i] = 'hit'; remain[i] = null }
  }
  for (let i = 0; i < 4; i++) {
    if (res[i] === 'hit') continue
    const idx = remain.indexOf(guess[i])
    if (idx >= 0) { res[i] = 'near'; remain[idx] = null }
  }
  return res
}

let stats = loadStats()
let answer = ANSWERS[0]
let row = 0
let buf = ''
let over = false
/** @type {string[][]} */
let marks = []
let keyState = {}

function pickAnswer() {
  const i = Math.floor(Math.random() * ANSWERS.length)
  return ANSWERS[i]
}

function renderBoard() {
  const board = byId('board')
  board.textContent = ''
  for (let r = 0; r < 5; r++) {
    const rowEl = document.createElement('div')
    rowEl.className = 'row'
    rowEl.setAttribute('role', 'row')
    const guess = r < marks.length ? marks[r].guess : (r === row ? buf : '')
    const mark = r < marks.length ? marks[r].mark : null
    for (let c = 0; c < 4; c++) {
      const cell = document.createElement('div')
      cell.className = 'cell' + (mark ? ' ' + mark[c] : '')
      cell.setAttribute('role', 'gridcell')
      cell.textContent = guess[c] || ''
      rowEl.appendChild(cell)
    }
    board.appendChild(rowEl)
  }
}

function renderKeys() {
  const root = byId('keys')
  root.textContent = ''
  uniqueChars(answer).forEach((ch) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'key' + (keyState[ch] ? ' ' + keyState[ch] : '')
    b.textContent = ch
    b.addEventListener('click', () => typeChar(ch))
    root.appendChild(b)
  })
}

function render() {
  byId('wins').textContent = String(stats.wins)
  byId('played').textContent = String(stats.played)
  renderBoard()
  renderKeys()
}

function typeChar(ch) {
  if (over || buf.length >= 4) return
  buf += ch
  renderBoard()
}

function submit() {
  if (over) return
  if (buf.length !== 4) { showToast('先凑齐四个字'); return }
  if (!ANSWERS.includes(buf)) { showToast('不在本局词库里，换四个字'); return }
  const mark = scoreGuess(buf, answer)
  marks.push({ guess: buf, mark })
  mark.forEach((m, i) => {
    const ch = buf[i]
    const prev = keyState[ch]
    if (m === 'hit' || prev === 'hit') keyState[ch] = 'hit'
    else if (m === 'near' || prev === 'near') keyState[ch] = prev === 'hit' ? 'hit' : 'near'
    else if (!prev) keyState[ch] = 'miss'
  })
  if (buf === answer) {
    over = true
    stats.wins += 1
    stats.played += 1
    saveStats(stats)
    byId('status').textContent = '猜中了：' + answer
    showToast('猜中了')
  } else if (marks.length >= 5) {
    over = true
    stats.played += 1
    saveStats(stats)
    byId('status').textContent = '本局答案是「' + answer + '」'
    showToast('本局结束')
  } else {
    row += 1
    buf = ''
    byId('status').textContent = '还有 ' + (5 - marks.length) + ' 次'
  }
  render()
}

function fresh() {
  answer = pickAnswer()
  row = 0
  buf = ''
  over = false
  marks = []
  keyState = {}
  byId('status').textContent = '从常用成语里猜一个。绿=位置对，杏=字对位不对。'
  render()
}

byId('btn-del').addEventListener('click', () => {
  if (over || !buf) return
  buf = buf.slice(0, -1)
  renderBoard()
})
byId('btn-enter').addEventListener('click', submit)
byId('btn-new').addEventListener('click', () => { fresh(); showToast('新局') })
fresh()
