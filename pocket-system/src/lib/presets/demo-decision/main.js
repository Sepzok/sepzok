/**
 * 本机决策 — sepzok.decision.systemOne
 * storage: sepzap-demo-decision-
 */
var PREFIX = 'sepzap-demo-decision-'
var KEYS = {
  mode: PREFIX + 'mode',
  state: PREFIX + 'state',
  ask: PREFIX + 'ask',
  criteria: PREFIX + 'criteria',
}

var MODE_DEFAULTS = {
  choice: {
    ask: '更合适的是哪一家？',
    criteria: {
      A: '清汤面馆，步行八分钟',
      B: '重油火锅，步行三分钟',
      C: '西餐厅，步行二十五分钟',
    },
  },
  score: {
    ask: '这件事有多紧急？（1 最低，5 最高）',
    criteria: {
      '1': '可以改天再办',
      '2': '这周内办完即可',
      '3': '今天最好办掉',
      '4': '接下来一两小时内',
      '5': '马上就要处理',
    },
  },
  noul: {
    ask: '用户现在就该出门吃饭。',
    criteria: {},
  },
}

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    toast('本地保存失败', 'error')
    return false
  }
}
var toastTimer = null
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
  if (toastTimer) clearTimeout(toastTimer)
  if (msg) toastTimer = setTimeout(function () { el.hidden = true }, 2800)
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasDecision() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.decision &&
    typeof sepzok.decision.systemOne === 'function'
  )
}

var mode = loadJSON(KEYS.mode, 'choice')
if (mode !== 'choice' && mode !== 'score' && mode !== 'noul') mode = 'choice'
var stateEl = byId('state')
var askEl = byId('ask')
stateEl.value = loadJSON(KEYS.state, stateEl.value) || stateEl.value
askEl.value = loadJSON(KEYS.ask, MODE_DEFAULTS[mode].ask) || MODE_DEFAULTS[mode].ask

function criteriaEntries(obj) {
  var out = []
  if (!obj || typeof obj !== 'object') return out
  Object.keys(obj).forEach(function (k) {
    out.push({ key: k, label: String(obj[k] || '') })
  })
  return out
}

function readCriteriaFromDom() {
  var rows = document.querySelectorAll('#criteria-list .criteria-row')
  var out = {}
  rows.forEach(function (row) {
    var key = row.getAttribute('data-key') || ''
    var input = row.querySelector('input')
    if (!key || !input) return
    var label = String(input.value || '').trim()
    if (label) out[key] = label
  })
  return out
}

function renderCriteria() {
  var box = byId('criteria-box')
  var list = byId('criteria-list')
  var label = byId('criteria-label')
  var askLabel = byId('ask-label')
  list.textContent = ''
  if (mode === 'noul') {
    box.hidden = true
    askLabel.textContent = '陈述'
    return
  }
  box.hidden = false
  askLabel.textContent = '问题'
  label.textContent = mode === 'score' ? '分数档' : '选项'
  var saved = loadJSON(KEYS.criteria, null)
  var source =
    saved && saved.mode === mode && saved.values
      ? saved.values
      : MODE_DEFAULTS[mode].criteria
  criteriaEntries(source).forEach(function (row) {
    var wrap = document.createElement('div')
    wrap.className = 'criteria-row'
    wrap.setAttribute('data-key', row.key)
    var keyEl = document.createElement('span')
    keyEl.className = 'criteria-key'
    keyEl.textContent = row.key
    var input = document.createElement('input')
    input.type = 'text'
    input.maxLength = 80
    input.value = row.label
    input.setAttribute('aria-label', '选项 ' + row.key)
    input.addEventListener('input', persistDraft)
    wrap.appendChild(keyEl)
    wrap.appendChild(input)
    list.appendChild(wrap)
  })
}

function persistDraft() {
  saveJSON(KEYS.mode, mode)
  saveJSON(KEYS.state, stateEl.value)
  saveJSON(KEYS.ask, askEl.value)
  if (mode !== 'noul') {
    saveJSON(KEYS.criteria, { mode: mode, values: readCriteriaFromDom() })
  }
}

function setMode(next) {
  if (next !== 'choice' && next !== 'score' && next !== 'noul') return
  mode = next
  document.querySelectorAll('#mode-row .chip').forEach(function (c) {
    c.classList.toggle('is-active', c.getAttribute('data-mode') === mode)
  })
  var savedAsk = loadJSON(KEYS.ask, null)
  if (!savedAsk || !String(savedAsk).trim()) {
    askEl.value = MODE_DEFAULTS[mode].ask
  }
  renderCriteria()
  persistDraft()
}

function formatAnswer(answer) {
  if (!answer || typeof answer !== 'object') return '没有返回答案。'
  var lines = []
  if (typeof answer.choice === 'string' && answer.choice) {
    lines.push('选择：' + answer.choice)
  }
  if (typeof answer.score === 'number') {
    lines.push('分数：' + answer.score)
  }
  if (typeof answer.noul === 'number') {
    lines.push(answer.noul >= 0.5 ? '判断：是' : '判断：否')
    lines.push('倾向：' + (Math.round(answer.noul * 100) / 100))
  }
  if (typeof answer.confidence === 'number') {
    lines.push('把握：' + Math.round(answer.confidence * 100) + '%')
  }
  if (answer.probabilities && typeof answer.probabilities === 'object') {
    var parts = []
    Object.keys(answer.probabilities).forEach(function (k) {
      var p = answer.probabilities[k]
      if (typeof p === 'number') {
        parts.push(k + ' ' + Math.round(p * 100) + '%')
      }
    })
    if (parts.length) lines.push('分布：' + parts.join(' · '))
  }
  return lines.length ? lines.join('\n') : '没有返回答案。'
}

function unwrapResult(result) {
  var data = (result && result.result) || result
  var answers = (data && data.answers) || {}
  return answers.q1 || null
}

var pill = byId('cap-pill')
if (!hasDecision()) {
  showBanner('当前还不能做本机决策。请到设置 → 语音与模型，装好多语言决策后再试。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  pill.textContent = '可判断'
  pill.classList.add('is-ok')
}

document.querySelectorAll('#mode-row .chip').forEach(function (btn) {
  btn.classList.toggle('is-active', btn.getAttribute('data-mode') === mode)
})
byId('mode-row').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip')
  if (!btn) return
  setMode(btn.getAttribute('data-mode') || 'choice')
})
stateEl.addEventListener('input', persistDraft)
askEl.addEventListener('input', persistDraft)
renderCriteria()

byId('btn-go').addEventListener('click', function () {
  var state = stateEl.value.trim()
  var ask = askEl.value.trim()
  persistDraft()
  if (!state) { toast('先写情境', 'error'); return }
  if (!ask) { toast(mode === 'noul' ? '先写陈述' : '先写问题', 'error'); return }
  if (!hasDecision()) {
    toast('当前环境还不能做本机决策', 'error')
    return
  }
  var criteria = mode === 'noul' ? {} : readCriteriaFromDom()
  if (mode !== 'noul' && Object.keys(criteria).length < 2) {
    toast(mode === 'score' ? '至少保留两档分数' : '至少写两个选项', 'error')
    return
  }
  var btn = byId('btn-go')
  btn.disabled = true
  toast('正在判断…', 'busy')
  sepzok.decision.systemOne({
    state: state,
    questions: {
      q1: {
        type: mode,
        instructions: ask,
        criteria: criteria,
      },
    },
  }).then(function (result) {
    var answer = unwrapResult(result)
    if (!answer) throw new Error('判断失败，请再试一次。')
    byId('out').textContent = formatAnswer(answer)
    toast('已判断', 'ok')
  }).catch(function (err) {
    byId('out').textContent = '判断失败。'
    toast((err && err.message) || '判断失败，请再试一次。', 'error')
  }).then(function () {
    btn.disabled = false
  })
})
