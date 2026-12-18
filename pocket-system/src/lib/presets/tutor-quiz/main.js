/**
 * 陪学小测本 — list / edit / run / results，首开种子小测
 */
const PREFIX = 'pocket-tutor-quiz-'
const KEYS = {
  quizzes: PREFIX + 'quizzes',
  seeded: PREFIX + 'seeded',
  best: PREFIX + 'best',
}
const LABELS = ['A', 'B', 'C', 'D']

function byId(id) { return document.getElementById(id) }
function uid() {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 7)
}

let toastTimer = null
function showToast(msg) {
  const el = byId('toast')
  if (!el) return
  el.hidden = false; el.textContent = msg; el.classList.add('is-on')
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.classList.remove('is-on'); el.hidden = true }, 2400)
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch { showToast('本地数据读取失败'); return fallback }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch { showToast('本地保存失败，空间可能已满'); return false }
}

function blankQuestion() {
  return { id: uid(), stem: '', options: ['', '', '', ''], correct: 0, explanation: '' }
}
function blankQuiz() {
  return { id: uid(), title: '', questions: [blankQuestion()], updatedAt: Date.now() }
}

function seedQuiz() {
  return {
    id: uid(),
    title: '分数小测（示例）',
    updatedAt: Date.now(),
    questions: [
      {
        id: uid(),
        stem: '1/2 + 1/4 等于多少？',
        options: ['1/6', '2/6', '3/4', '1/8'],
        correct: 2,
        explanation: '通分后 2/4 + 1/4 = 3/4。',
      },
      {
        id: uid(),
        stem: '把 0.5 写成最简分数是？',
        options: ['5/10', '1/2', '2/4', '50/100'],
        correct: 1,
        explanation: '0.5 = 5/10，约分后为 1/2。',
      },
      {
        id: uid(),
        stem: '下列哪个大于 2/3？',
        options: ['1/2', '3/5', '5/6', '4/7'],
        correct: 2,
        explanation: '5/6 ≈ 0.833，大于 2/3 ≈ 0.667。',
      },
    ],
  }
}

function ensureSeed() {
  if (localStorage.getItem(KEYS.seeded)) return
  const existing = loadJSON(KEYS.quizzes, null)
  if (!Array.isArray(existing) || !existing.length) saveJSON(KEYS.quizzes, [seedQuiz()])
  localStorage.setItem(KEYS.seeded, '1')
}

function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) { root.style.setProperty('--vvh', window.innerHeight + 'px'); return }
    root.style.setProperty('--vvh', vv.height + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.addEventListener('resize', apply)
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement) || !t.matches('input, textarea')) return
    window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120)
  })
}

ensureSeed()
installKeyboardAssist()

/** @type {{ id: string, title: string, questions: any[], updatedAt: number }[]} */
let quizzes = loadJSON(KEYS.quizzes, [])
if (!Array.isArray(quizzes)) quizzes = []
/** @type {Record<string, { correct: number, total: number, at: number }>} */
let bestMap = loadJSON(KEYS.best, {})
if (!bestMap || typeof bestMap !== 'object') bestMap = {}

let view = 'list'
let draft = null
let runQuizId = null
let runIndex = 0
let runCorrect = 0
let lastPick = null

function persist() { return saveJSON(KEYS.quizzes, quizzes) }
function persistBest() { return saveJSON(KEYS.best, bestMap) }

const TITLES = { list: '题库', edit: '编辑小测', run: '作答中', feedback: '核对', summary: '本轮结束' }

function setView(next) {
  view = next
  ;['list', 'edit', 'run', 'feedback', 'summary'].forEach((name) => {
    const el = byId('view-' + name)
    if (el) el.hidden = name !== next
  })
  byId('app').dataset.view = next
  byId('btn-back').hidden = next === 'list'
  byId('page-sub').textContent = TITLES[next] || '陪学小测本'
}

function renderList() {
  const ul = byId('quiz-list')
  const empty = byId('list-empty')
  ul.textContent = ''
  const list = quizzes.slice().sort((a, b) => b.updatedAt - a.updatedAt)
  if (!list.length) { ul.hidden = true; empty.hidden = false; return }
  ul.hidden = false; empty.hidden = true
  list.forEach((q) => {
    const li = document.createElement('li')
    li.className = 'quiz-item'
    const name = document.createElement('h2'); name.className = 'quiz-name'; name.textContent = q.title || '未命名小测'
    const meta = document.createElement('p')
    meta.className = 'quiz-meta'
    const best = bestMap[q.id]
    const bestText = best
      ? ' · 最佳 ' + best.correct + '/' + best.total
      : ''
    meta.textContent = (q.questions || []).length + ' 题' + bestText
    const actions = document.createElement('div'); actions.className = 'quiz-actions'
    const take = document.createElement('button'); take.type = 'button'; take.className = 'btn btn-primary'; take.textContent = '开始小测'
    take.addEventListener('click', () => startRun(q.id))
    const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'btn btn-ghost'; edit.textContent = '编辑'
    edit.addEventListener('click', () => openEdit(q.id))
    actions.appendChild(take); actions.appendChild(edit)
    li.appendChild(name); li.appendChild(meta); li.appendChild(actions)
    ul.appendChild(li)
  })
}

function openEdit(id) {
  const existing = id ? quizzes.find((q) => q.id === id) : null
  if (existing) {
    draft = {
      id: existing.id,
      title: existing.title,
      questions: (existing.questions || []).map((qq) => ({
        id: qq.id || uid(),
        stem: qq.stem || '',
        options: [0, 1, 2, 3].map((i) => String((qq.options || [])[i] || '')),
        correct: Number.isInteger(qq.correct) ? qq.correct : 0,
        explanation: qq.explanation || '',
      })),
      updatedAt: existing.updatedAt,
    }
    if (!draft.questions.length) draft.questions = [blankQuestion()]
  } else {
    draft = blankQuiz()
  }
  byId('quiz-title').value = draft.title || ''
  byId('edit-error').hidden = true
  renderEditor()
  setView('edit')
}

function renderEditor() {
  const root = byId('questions')
  root.textContent = ''
  draft.questions.forEach((q, qi) => {
    const card = document.createElement('article')
    card.className = 'q-card'
    const head = document.createElement('div'); head.className = 'q-card-head'
    const label = document.createElement('h3'); label.className = 'section-label'; label.textContent = '第 ' + (qi + 1) + ' 题'
    const del = document.createElement('button'); del.type = 'button'; del.className = 'btn btn-ghost'; del.textContent = '删题'
    del.style.minHeight = '40px'; del.style.fontSize = '0.9rem'
    del.addEventListener('click', () => {
      if (draft.questions.length <= 1) { showToast('至少保留一题'); return }
      draft.questions.splice(qi, 1); renderEditor()
    })
    head.appendChild(label); head.appendChild(del)

    const stem = document.createElement('textarea')
    stem.className = 'field field-area'; stem.rows = 2; stem.placeholder = '题干'; stem.value = q.stem
    stem.addEventListener('input', () => { q.stem = stem.value })

    card.appendChild(head); card.appendChild(stem)

    q.options.forEach((opt, oi) => {
      const row = document.createElement('div'); row.className = 'opt-edit'
      const mark = document.createElement('button')
      mark.type = 'button'; mark.className = 'correct-btn' + (q.correct === oi ? ' is-on' : '')
      mark.textContent = LABELS[oi]
      mark.setAttribute('aria-label', '设为正确答案 ' + LABELS[oi])
      mark.addEventListener('click', () => { q.correct = oi; renderEditor() })
      const input = document.createElement('input')
      input.className = 'field'; input.type = 'text'; input.maxLength = 80; input.placeholder = '选项 ' + LABELS[oi]
      input.value = opt; input.style.marginBottom = '0'
      input.addEventListener('input', () => { q.options[oi] = input.value })
      row.appendChild(mark); row.appendChild(input)
      card.appendChild(row)
    })

    const exp = document.createElement('textarea')
    exp.className = 'field field-area'; exp.rows = 2; exp.placeholder = '解析（作答后显示）'; exp.value = q.explanation
    exp.addEventListener('input', () => { q.explanation = exp.value })
    card.appendChild(exp)
    root.appendChild(card)
  })
}

function saveDraft() {
  const err = byId('edit-error')
  const title = (byId('quiz-title').value || '').trim()
  if (!title) { err.hidden = false; err.textContent = '请填写小测名称'; return }
  for (let i = 0; i < draft.questions.length; i++) {
    const q = draft.questions[i]
    if (!(q.stem || '').trim()) { err.hidden = false; err.textContent = '第 ' + (i + 1) + ' 题缺少题干'; return }
    if (q.options.some((o) => !(o || '').trim())) { err.hidden = false; err.textContent = '第 ' + (i + 1) + ' 题选项未填完'; return }
  }
  draft.title = title
  draft.updatedAt = Date.now()
  const idx = quizzes.findIndex((q) => q.id === draft.id)
  if (idx >= 0) quizzes[idx] = draft
  else quizzes.push(draft)
  if (!persist()) return
  err.hidden = true
  showToast('已保存')
  setView('list')
  renderList()
}

function startRun(id) {
  const quiz = quizzes.find((q) => q.id === id)
  if (!quiz || !(quiz.questions || []).length) { showToast('这套小测没有题目'); return }
  runQuizId = id; runIndex = 0; runCorrect = 0; lastPick = null
  renderRun(); setView('run')
}

function currentQuiz() { return quizzes.find((q) => q.id === runQuizId) }

function renderRun() {
  const quiz = currentQuiz()
  const q = quiz.questions[runIndex]
  byId('run-progress').textContent = (runIndex + 1) + ' / ' + quiz.questions.length
  byId('run-stem').textContent = q.stem
  const root = byId('run-options')
  root.textContent = ''
  q.options.forEach((opt, i) => {
    const b = document.createElement('button')
    b.type = 'button'; b.className = 'opt-btn'
    b.innerHTML = '<span class="opt-key">' + LABELS[i] + '</span> ' + opt.replace(/</g, '&lt;')
    b.addEventListener('click', () => pickOption(i))
    root.appendChild(b)
  })
}

function pickOption(i) {
  const quiz = currentQuiz()
  const q = quiz.questions[runIndex]
  lastPick = i
  const ok = i === q.correct
  if (ok) runCorrect += 1
  const badge = byId('feedback-badge')
  badge.textContent = ok ? '正确' : '不正确'
  badge.className = 'feedback-badge ' + (ok ? 'is-ok' : 'is-bad')
  byId('feedback-title').textContent = '解析'
  byId('feedback-body').textContent = q.explanation || ('正确答案是 ' + LABELS[q.correct] + '。')
  byId('btn-next').textContent = runIndex >= quiz.questions.length - 1 ? '查看结果' : '下一题'
  setView('feedback')
}

function goNext() {
  const quiz = currentQuiz()
  if (runIndex >= quiz.questions.length - 1) {
    const total = quiz.questions.length
    byId('summary-score').textContent = runCorrect + ' / ' + total
    const rate = total ? runCorrect / total : 0
    const prev = bestMap[quiz.id]
    const isBest = !prev || runCorrect > prev.correct || (runCorrect === prev.correct && total <= prev.total)
    if (isBest) {
      bestMap[quiz.id] = { correct: runCorrect, total, at: Date.now() }
      persistBest()
    }
    const best = bestMap[quiz.id]
    let note = rate === 1 ? '全对，很扎实。' : rate >= 0.6 ? '不错，错题可以再练一轮。' : '先回去看看解析，再测一次。'
    if (best) note += ' 最佳记录 ' + best.correct + '/' + best.total + (isBest ? '（本轮刷新）' : '') + '。'
    byId('summary-note').textContent = note
    setView('summary')
    return
  }
  runIndex += 1
  renderRun()
  setView('run')
}

byId('btn-back').addEventListener('click', () => {
  if (view === 'edit') {
    if (!window.confirm('放弃未保存的修改？')) return
  }
  setView('list'); renderList()
})
byId('btn-new-quiz').addEventListener('click', () => openEdit(null))
byId('btn-add-q').addEventListener('click', () => { draft.questions.push(blankQuestion()); renderEditor() })
byId('btn-save-quiz').addEventListener('click', saveDraft)
byId('btn-delete-quiz').addEventListener('click', () => {
  if (!draft) return
  if (!window.confirm('删除整套小测？此操作不可撤销。')) return
  quizzes = quizzes.filter((q) => q.id !== draft.id)
  if (!persist()) return
  showToast('已删除'); setView('list'); renderList()
})
byId('btn-next').addEventListener('click', goNext)
byId('btn-retry').addEventListener('click', () => startRun(runQuizId))
byId('btn-summary-back').addEventListener('click', () => { setView('list'); renderList() })

renderList()
