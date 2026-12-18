/**
 * Official template demo: fraction-story
 * Parent-led fraction tutor — animated pie/bar, streak, local progress
 *
 * Pattern:
 * 1) Show shaded fraction graphic; parent/child picks an option
 * 2) Tips per level; streak toast; celebrate on complete
 * 3) Progress under pocket-fraction-story- (local only)
 * Copy-to-use: after copy, storage is per app id.
 */
const PREFIX = 'pocket-fraction-story-'
const KEYS = { progress: PREFIX + 'progress' }

const LEVELS = [
  {
    id: 'half-pie',
    prompt: '阴影部分是整块的几分之几？',
    tip: '把圆对半切开，涂色的一半就是二分之一。',
    kind: 'pie',
    num: 1,
    den: 2,
    choices: ['1/2', '1/3', '2/3', '1/4'],
    answer: '1/2',
  },
  {
    id: 'third-pie',
    prompt: '这块饼被吃掉了几分之几？',
    tip: '三等份里吃掉一份，就是三分之一。',
    kind: 'pie',
    num: 1,
    den: 3,
    choices: ['1/2', '1/3', '1/4', '2/3'],
    answer: '1/3',
  },
  {
    id: 'quarter-bar',
    prompt: '色条表示多长？',
    tip: '整条分成四格，涂色一格就是四分之一。',
    kind: 'bar',
    num: 1,
    den: 4,
    choices: ['1/2', '1/3', '1/4', '3/4'],
    answer: '1/4',
  },
  {
    id: 'two-thirds-pie',
    prompt: '涂色部分是？',
    tip: '三份里涂了两份，分子是 2，分母是 3。',
    kind: 'pie',
    num: 2,
    den: 3,
    choices: ['1/3', '2/3', '1/2', '3/4'],
    answer: '2/3',
  },
  {
    id: 'three-fourths-bar',
    prompt: '蓝色占整条的几分之几？',
    tip: '四格里亮了三格，读作四分之三。',
    kind: 'bar',
    num: 3,
    den: 4,
    choices: ['1/4', '1/2', '2/3', '3/4'],
    answer: '3/4',
  },
  {
    id: 'two-fifths-pie',
    prompt: '阴影一共几份？用分数表示。',
    tip: '先数总份数（分母），再数涂色份数（分子）。',
    kind: 'pie',
    num: 2,
    den: 5,
    choices: ['2/5', '1/5', '3/5', '2/4'],
    answer: '2/5',
  },
  {
    id: 'one-fifth-bar',
    prompt: '最短的那一截是整条的？',
    tip: '五等份中的一格，就是五分之一。',
    kind: 'bar',
    num: 1,
    den: 5,
    choices: ['1/4', '1/5', '2/5', '1/3'],
    answer: '1/5',
  },
  {
    id: 'three-fifths-pie',
    prompt: '看图选分数。',
    tip: '五份涂了三份：分子 3，分母 5。',
    kind: 'pie',
    num: 3,
    den: 5,
    choices: ['2/5', '3/5', '3/4', '1/2'],
    answer: '3/5',
  },
]

function byId(id) {
  return document.getElementById(id)
}

function setStatus(text, kind) {
  const el = byId('status')
  if (!el) return
  el.textContent = text || ''
  el.classList.toggle('error', kind === 'error')
  el.classList.toggle('ok', kind === 'ok')
}

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false
  el.textContent = msg
  el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    el.classList.remove('is-on')
    setTimeout(() => {
      el.hidden = true
    }, 220)
  }, 1600)
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    setStatus('本地保存失败（空间不足或隐私模式）', 'error')
    byId('empty').hidden = false
    showToast('本地保存失败')
    return false
  }
}

function installKeyboardAssist() {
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

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

function polar(cx, cy, r, angle) {
  return {
    x: cx + r * Math.cos(angle),
    y: cy + r * Math.sin(angle),
  }
}

function pieSvg(num, den) {
  const pie = cssVar('--color-pie', '#e06b56')
  const empty = cssVar('--color-pie-empty', '#efe2d2')
  const ink = cssVar('--color-ink', '#2c241c')
  const size = 200
  const cx = 100
  const cy = 100
  const r = 78
  const parts = []
  for (let i = 0; i < den; i++) {
    const a0 = -Math.PI / 2 + (i / den) * Math.PI * 2
    const a1 = -Math.PI / 2 + ((i + 1) / den) * Math.PI * 2
    const p0 = polar(cx, cy, r, a0)
    const p1 = polar(cx, cy, r, a1)
    const large = a1 - a0 > Math.PI ? 1 : 0
    const fill = i < num ? pie : empty
    const delay = (i * 55) + 'ms'
    parts.push(
      '<path class="slice" style="animation-delay:' +
        delay +
        '" d="M' +
        cx +
        ',' +
        cy +
        ' L' +
        p0.x +
        ',' +
        p0.y +
        ' A' +
        r +
        ',' +
        r +
        ' 0 ' +
        large +
        ' 1 ' +
        p1.x +
        ',' +
        p1.y +
        ' Z" fill="' +
        fill +
        '" stroke="' +
        ink +
        '" stroke-width="1.5"/>',
    )
  }
  return (
    '<svg viewBox="0 0 ' +
    size +
    ' ' +
    size +
    '" role="img" aria-label="分数饼图 ' +
    num +
    '/' +
    den +
    '">' +
    parts.join('') +
    '</svg>'
  )
}

function barHtml(num, den) {
  const wrap = document.createElement('div')
  wrap.className = 'bar-wrap'
  const track = document.createElement('div')
  track.className = 'bar-track'
  track.setAttribute('role', 'img')
  track.setAttribute('aria-label', '分段条 ' + num + '/' + den)
  for (let i = 0; i < den; i++) {
    const seg = document.createElement('div')
    seg.className = 'bar-seg'
    track.appendChild(seg)
    if (i < num) {
      window.setTimeout(() => {
        seg.classList.add('is-on')
      }, 40 + i * 70)
    }
  }
  const label = document.createElement('div')
  label.className = 'bar-label'
  label.textContent = '整条分成 ' + den + ' 等份'
  wrap.appendChild(track)
  wrap.appendChild(label)
  return wrap
}

let progress = loadJSON(KEYS.progress, { index: 0, cleared: 0, bestStreak: 0 })
if (!progress || typeof progress !== 'object') {
  progress = { index: 0, cleared: 0, bestStreak: 0 }
}
let index = Math.max(0, Math.min(LEVELS.length, Number(progress.index) || 0))
let locked = false
let streak = 0
let firstVisit = progress.cleared === 0 && index === 0

function persist() {
  progress.index = index
  progress.cleared = Math.max(progress.cleared | 0, index)
  progress.bestStreak = Math.max(progress.bestStreak | 0, streak)
  saveJSON(KEYS.progress, progress)
}

function updateProgressLabel() {
  const done = Math.min(index, LEVELS.length)
  byId('progress-text').textContent = done + '/' + LEVELS.length
  const streakEl = byId('streak')
  streakEl.textContent = '连对 ' + streak
  streakEl.classList.remove('is-bump')
  void streakEl.offsetWidth
  if (streak > 0) streakEl.classList.add('is-bump')
}

function showComplete() {
  byId('lesson').hidden = true
  byId('result').hidden = false
  byId('tip').textContent = '可以再练一遍巩固，或清除进度从头挑战。'
  byId('result-title').textContent = '本课完成'
  byId('result-body').textContent =
    '一共 ' +
    LEVELS.length +
    ' 关都答对了。最高连对 ' +
    Math.max(streak, progress.bestStreak | 0) +
    '。可以再练一遍，或清除进度从头开始。'
  setStatus('全部通关', 'ok')
  showToast('恭喜完成本课')
  updateProgressLabel()
}

function renderLevel() {
  if (index >= LEVELS.length) {
    showComplete()
    return
  }
  locked = false
  byId('lesson').hidden = false
  byId('result').hidden = true
  const lv = LEVELS[index]
  byId('level-tag').textContent = '第 ' + (index + 1) + ' 关'
  byId('prompt').textContent = lv.prompt
  byId('tip').textContent = '提示：' + lv.tip
  const visual = byId('visual')
  visual.textContent = ''
  if (lv.kind === 'pie') {
    visual.innerHTML = pieSvg(lv.num, lv.den)
  } else {
    visual.appendChild(barHtml(lv.num, lv.den))
  }
  const choices = byId('choices')
  choices.textContent = ''
  const opts = lv.choices.slice()
  for (let i = opts.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0
    const t = opts[i]
    opts[i] = opts[j]
    opts[j] = t
  }
  for (const label of opts) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'choice'
    btn.textContent = label
    btn.addEventListener('click', () => onChoose(btn, label, lv.answer))
    choices.appendChild(btn)
  }
  updateProgressLabel()
  setStatus('和孩子一起看图再选', 'ok')
  if (firstVisit && index === 0) {
    showToast('先读提示，再点答案')
    firstVisit = false
  }
}

function onChoose(btn, label, answer) {
  if (locked) return
  locked = true
  const buttons = Array.from(document.querySelectorAll('.choice'))
  for (const b of buttons) {
    b.disabled = true
    if (b.textContent === answer) b.classList.add('is-correct')
  }
  if (label === answer) {
    btn.classList.add('is-correct')
    streak += 1
    setStatus('答对了', 'ok')
    showToast(streak >= 2 ? '连对 ' + streak : '答对了')
    index += 1
    persist()
    updateProgressLabel()
    window.setTimeout(renderLevel, 720)
  } else {
    btn.classList.add('is-wrong')
    streak = 0
    updateProgressLabel()
    setStatus('再看一眼图，然后重试', 'error')
    showToast('再试一次')
    window.setTimeout(() => {
      locked = false
      for (const b of buttons) {
        b.disabled = false
        b.classList.remove('is-wrong', 'is-correct')
      }
    }, 900)
  }
}

function openDialog() {
  byId('dialog').hidden = false
}

function closeDialog() {
  byId('dialog').hidden = true
}

installKeyboardAssist()
renderLevel()

byId('btn-again').onclick = () => {
  index = 0
  streak = 0
  persist()
  renderLevel()
  showToast('重新开始')
}

byId('btn-reset-progress').onclick = () => {
  openDialog()
}

byId('dialog-cancel').onclick = () => closeDialog()

byId('dialog-ok').onclick = () => {
  index = 0
  streak = 0
  progress = { index: 0, cleared: 0, bestStreak: 0 }
  saveJSON(KEYS.progress, progress)
  closeDialog()
  renderLevel()
  setStatus('进度已清除', 'ok')
  showToast('进度已清除')
}

byId('dialog').addEventListener('click', (e) => {
  if (e.target === byId('dialog')) closeDialog()
})
