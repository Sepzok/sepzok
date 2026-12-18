const PREFIX = 'pocket-zhuanchang-'
const KEYS = {
  session: PREFIX + 'session',
  history: PREFIX + 'history',
  duration: PREFIX + 'duration',
  customMin: PREFIX + 'custom-min',
}

const RING_C = 326.726
const FOCUS_MS = 25 * 60 * 1000
const SNOOZE_MS = 5 * 60 * 1000
const MIN_CUSTOM = 3
const MAX_CUSTOM = 180
const HISTORY_MAX = 12
const TICK_MS = 250

/** Keep focused inputs above the soft keyboard (iframe / WebView). */
function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vvh', `${window.innerHeight}px`)
      root.style.setProperty('--vv-offset-top', '0px')
      return
    }
    root.style.setProperty('--vvh', `${vv.height}px`)
    root.style.setProperty('--vv-offset-top', `${vv.offsetTop}px`)
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.visualViewport?.addEventListener('scroll', apply)
  window.addEventListener('resize', apply)
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement)) return
    if (!t.matches('input, textarea, select, [contenteditable="true"]')) return
    apply()
    window.setTimeout(() => {
      t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    }, 120)
  })
}

/** @typedef {'setup'|'away'|'due'|'landed'|'focus'} Stage */
/** @typedef {{ stage: Stage, task: string, endsAt: number, totalMs: number, kind: 'away'|'focus' }} Session */
/** @typedef {{ id: string, text: string, at: number, outcome: string }} HistoryItem */

const els = {
  app: document.getElementById('app'),
  tagline: document.getElementById('tagline'),
  btnNotify: document.getElementById('btn-notify'),
  toast: document.getElementById('toast'),
  anchorInput: document.getElementById('anchor-input'),
  anchorCount: document.getElementById('anchor-count'),
  anchorError: document.getElementById('anchor-error'),
  customDur: document.getElementById('custom-dur'),
  customMin: document.getElementById('custom-min'),
  btnDepart: document.getElementById('btn-depart'),
  awayTask: document.getElementById('away-task'),
  countdown: document.getElementById('countdown'),
  ringProgress: document.getElementById('ring-progress'),
  endsAt: document.getElementById('ends-at'),
  btnReturnEarly: document.getElementById('btn-return-early'),
  btnCancelAway: document.getElementById('btn-cancel-away'),
  dueTask: document.getElementById('due-task'),
  btnDueLand: document.getElementById('btn-due-land'),
  btnSnoozeDue: document.getElementById('btn-snooze-due'),
  landedTask: document.getElementById('landed-task'),
  btnStartFocus: document.getElementById('btn-start-focus'),
  btnSnooze: document.getElementById('btn-snooze'),
  btnSwap: document.getElementById('btn-swap'),
  btnDone: document.getElementById('btn-done'),
  focusTask: document.getElementById('focus-task'),
  focusCountdown: document.getElementById('focus-countdown'),
  focusRing: document.getElementById('focus-ring'),
  btnFocusDone: document.getElementById('btn-focus-done'),
  btnFocusAbort: document.getElementById('btn-focus-abort'),
  historyList: document.getElementById('history-list'),
  historyEmpty: document.getElementById('history-empty'),
  historyCount: document.getElementById('history-count'),
  btnClearHistory: document.getElementById('btn-clear-history'),
  chips: Array.from(document.querySelectorAll('.dur-row .chip')),
  stages: {
    setup: document.querySelector('.stage-setup'),
    away: document.querySelector('.stage-away'),
    due: document.querySelector('.stage-due'),
    landed: document.querySelector('.stage-landed'),
    focus: document.querySelector('.stage-focus'),
  },
}

/** @type {Session | null} */
let session = null
/** @type {HistoryItem[]} */
let history = []
let selectedMin = 10
let useCustom = false
/** @type {ReturnType<typeof setInterval> | null} */
let tickId = null
/** @type {ReturnType<typeof setTimeout> | null} */
let toastTimer = null
const REMIND_TAG = 'zhuanchang-due'

function hasSepzokRemind() {
  return typeof sepzok !== 'undefined' && sepzok.remind
}

function uid() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    showToast('本地数据读取失败')
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    showToast('本地保存失败，空间可能已满')
  }
}

function showToast(msg) {
  if (!els.toast) return
  els.toast.hidden = false
  els.toast.textContent = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    els.toast.hidden = true
  }, 2600)
}

function formatMs(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function formatClock(ts) {
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatRelative(ts) {
  const d = new Date(ts)
  const now = new Date()
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  if (sameDay) {
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function setRing(el, remaining, total) {
  if (!el || !total) return
  const ratio = Math.min(1, Math.max(0, remaining / total))
  el.style.strokeDashoffset = String(RING_C * (1 - ratio))
}

function getDurationMs() {
  if (useCustom) {
    const n = Number.parseInt(String(els.customMin.value || '').trim(), 10)
    if (!Number.isFinite(n) || n < MIN_CUSTOM || n > MAX_CUSTOM) return null
    return n * 60 * 1000
  }
  return selectedMin * 60 * 1000
}

function setStage(stage) {
  els.app.dataset.stage = stage
  for (const [name, node] of Object.entries(els.stages)) {
    if (!node) continue
    node.hidden = name !== stage
  }
  const lines = {
    setup: '转移好过停止 · 堵不如疏',
    away: '外放中 · 到点唤你回来',
    due: '时间到 · 换场吧',
    landed: '落地 · 开这一场',
    focus: '在场 · 做着就好',
  }
  els.tagline.textContent = lines[stage] || lines.setup
}

function persistSession() {
  if (session) saveJSON(KEYS.session, session)
  else localStorage.removeItem(KEYS.session)
}

function clearSession() {
  session = null
  persistSession()
  stopTick()
  void clearAwayReminder()
}

function stopTick() {
  if (tickId != null) {
    clearInterval(tickId)
    tickId = null
  }
}

function startTick() {
  stopTick()
  tickId = setInterval(onTick, TICK_MS)
  onTick()
}

function pushHistory(text, outcome) {
  const item = { id: uid(), text, at: Date.now(), outcome }
  history = [item, ...history.filter((h) => h.text !== text)].slice(0, HISTORY_MAX)
  saveJSON(KEYS.history, history)
  renderHistory()
}

function renderHistory() {
  els.historyCount.textContent = String(history.length)
  els.historyList.innerHTML = ''
  const empty = history.length === 0
  els.historyEmpty.hidden = !empty
  els.btnClearHistory.hidden = empty
  for (const item of history) {
    const li = document.createElement('li')
    li.className = 'history-item'
    const reuse = document.createElement('button')
    reuse.type = 'button'
    reuse.className = 'reuse'
    reuse.textContent = item.text
    reuse.title = '用作新锚点'
    reuse.addEventListener('click', () => {
      if (session && (session.stage === 'away' || session.stage === 'focus')) {
        showToast('当前有进行中的计时，结束后再选')
        return
      }
      els.anchorInput.value = item.text
      updateCount()
      goSetup(false)
      showToast('已填入锚点')
    })
    const meta = document.createElement('span')
    meta.className = 'history-meta'
    meta.textContent = formatRelative(item.at)
    li.append(reuse, meta)
    els.historyList.appendChild(li)
  }
}

async function updateNotifyButton() {
  if (!hasSepzokRemind()) {
    els.btnNotify.textContent = '提醒不可用'
    els.btnNotify.disabled = true
    return
  }
  try {
    const p = await sepzok.remind.getPermission()
    if (p === 'granted') {
      els.btnNotify.textContent = '提醒已开'
      els.btnNotify.disabled = true
    } else if (p === 'denied') {
      els.btnNotify.textContent = '提醒被拒'
      els.btnNotify.disabled = true
    } else if (p === 'unsupported') {
      els.btnNotify.textContent = '提醒不可用'
      els.btnNotify.disabled = true
    } else {
      els.btnNotify.textContent = '开启提醒'
      els.btnNotify.disabled = false
    }
  } catch {
    els.btnNotify.textContent = '提醒不可用'
    els.btnNotify.disabled = true
  }
}

async function requestNotify() {
  if (!hasSepzokRemind()) {
    showToast('当前环境不支持系统通知')
    return
  }
  try {
    const current = await sepzok.remind.getPermission()
    if (current === 'granted') {
      updateNotifyButton()
      return
    }
    if (current === 'denied') {
      showToast('系统已拒绝通知，请在浏览器设置里开启')
      updateNotifyButton()
      return
    }
    if (current === 'unsupported') {
      showToast('当前环境不支持系统通知')
      updateNotifyButton()
      return
    }
    const result = await sepzok.remind.requestPermission()
    updateNotifyButton()
    if (result === 'granted') {
      showToast('到点会用系统通知唤你')
      try {
        await sepzok.remind.schedule({
          in: 300,
          title: '转场',
          body: '提醒已开启。外放结束时会通知你。',
          tag: REMIND_TAG + '-probe',
        })
      } catch {
        /* ignore preview failure */
      }
    } else {
      showToast('未开启通知：到点请回到本页查看')
    }
  } catch {
    showToast('无法请求通知权限')
  }
}

async function scheduleAwayReminder(task, endsAt) {
  if (!hasSepzokRemind()) return
  try {
    const perm = await sepzok.remind.getPermission()
    if (perm !== 'granted') return
    await sepzok.remind.cancelAll()
    await sepzok.remind.schedule({
      at: endsAt,
      title: '转场 · 该回来了',
      body: `下一场：${task}`,
      tag: REMIND_TAG,
      mode: 'persist',
    })
  } catch {
    /* host may reject invalid schedule */
  }
}

async function clearAwayReminder() {
  if (!hasSepzokRemind()) return
  try {
    await sepzok.remind.cancelAll()
  } catch {
    /* ignore */
  }
}

function showAnchorError(msg) {
  if (!msg) {
    els.anchorError.hidden = true
    els.anchorError.textContent = ''
    els.anchorInput.classList.remove('is-error')
    return
  }
  els.anchorError.hidden = false
  els.anchorError.textContent = msg
  els.anchorInput.classList.add('is-error')
}

function updateCount() {
  els.anchorCount.textContent = String(els.anchorInput.value.length)
}

function selectDuration(minOrCustom) {
  useCustom = minOrCustom === 'custom'
  if (!useCustom) selectedMin = Number(minOrCustom)
  for (const chip of els.chips) {
    const v = chip.getAttribute('data-min')
    chip.classList.toggle('is-active', useCustom ? v === 'custom' : v === String(selectedMin))
  }
  els.customDur.hidden = !useCustom
  saveJSON(KEYS.duration, { selectedMin, useCustom })
  if (useCustom) els.customMin.focus()
}

function goSetup(clearTask) {
  clearSession()
  setStage('setup')
  if (clearTask) {
    els.anchorInput.value = ''
    updateCount()
  }
  showAnchorError('')
}

function beginAway(task, totalMs) {
  const endsAt = Date.now() + totalMs
  session = {
    stage: 'away',
    task,
    endsAt,
    totalMs,
    kind: 'away',
  }
  persistSession()
  pushHistory(task, '出发')
  renderAway()
  setStage('away')
  startTick()
  void scheduleAwayReminder(task, endsAt)
}

function renderAway() {
  if (!session) return
  els.awayTask.textContent = session.task
  els.endsAt.textContent = `预计 ${formatClock(session.endsAt)} 唤你回来`
  const remaining = session.endsAt - Date.now()
  els.countdown.textContent = formatMs(remaining)
  setRing(els.ringProgress, remaining, session.totalMs)
}

function enterDue() {
  if (!session) return
  session.stage = 'due'
  persistSession()
  els.dueTask.textContent = session.task
  setStage('due')
  stopTick()
}

function enterLanded() {
  if (!session) return
  session.stage = 'landed'
  persistSession()
  els.landedTask.textContent = session.task
  setStage('landed')
  stopTick()
}

function beginFocus() {
  if (!session) return
  const task = session.task
  session = {
    stage: 'focus',
    task,
    endsAt: Date.now() + FOCUS_MS,
    totalMs: FOCUS_MS,
    kind: 'focus',
  }
  persistSession()
  els.focusTask.textContent = task
  setStage('focus')
  startTick()
}

function snooze(fromStage) {
  const task = session?.task || els.anchorInput.value.trim()
  if (!task) {
    goSetup(false)
    return
  }
  showToast(fromStage === 'due' ? '再给自己 5 分钟' : '延后 5 分钟外放')
  beginAway(task, SNOOZE_MS)
}

function onTick() {
  if (!session) return
  if (session.stage === 'away') {
    const remaining = session.endsAt - Date.now()
    if (remaining <= 0) {
      els.countdown.textContent = '00:00'
      setRing(els.ringProgress, 0, session.totalMs)
      enterDue()
      return
    }
    els.countdown.textContent = formatMs(remaining)
    setRing(els.ringProgress, remaining, session.totalMs)
  } else if (session.stage === 'focus') {
    const remaining = session.endsAt - Date.now()
    if (remaining <= 0) {
      els.focusCountdown.textContent = '00:00'
      setRing(els.focusRing, 0, session.totalMs)
      showToast('专注段落结束——可以收工或再开一场')
      enterLanded()
      return
    }
    els.focusCountdown.textContent = formatMs(remaining)
    setRing(els.focusRing, remaining, session.totalMs)
  }
}

function restoreSession() {
  const raw = loadJSON(KEYS.session, null)
  if (!raw || typeof raw !== 'object') return false
  if (!raw.task || !raw.endsAt || !raw.stage) return false
  session = raw
  if (session.stage === 'away') {
    if (Date.now() >= session.endsAt) {
      enterDue()
    } else {
      renderAway()
      setStage('away')
      startTick()
      void scheduleAwayReminder(session.task, session.endsAt)
    }
    return true
  }
  if (session.stage === 'due') {
    els.dueTask.textContent = session.task
    setStage('due')
    return true
  }
  if (session.stage === 'landed') {
    els.landedTask.textContent = session.task
    setStage('landed')
    return true
  }
  if (session.stage === 'focus') {
    if (Date.now() >= session.endsAt) {
      enterLanded()
    } else {
      els.focusTask.textContent = session.task
      setStage('focus')
      startTick()
    }
    return true
  }
  return false
}

function onDepart() {
  const task = els.anchorInput.value.trim()
  if (!task) {
    showAnchorError('先写下一件回来要做的事')
    els.anchorInput.focus()
    return
  }
  showAnchorError('')
  const ms = getDurationMs()
  if (ms == null) {
    showAnchorError(`自定时长请填 ${MIN_CUSTOM}～${MAX_CUSTOM} 分钟`)
    els.customMin.focus()
    return
  }
  saveJSON(KEYS.customMin, els.customMin.value.trim())
  void (async () => {
    if (hasSepzokRemind()) {
      try {
        const perm = await sepzok.remind.getPermission()
        if (perm === 'default') {
          await requestNotify()
        }
      } catch {
        /* continue without notify */
      }
    }
    beginAway(task, ms)
  })()
}

function bind() {
  els.anchorInput.addEventListener('input', () => {
    updateCount()
    if (els.anchorInput.value.trim()) showAnchorError('')
  })

  for (const chip of els.chips) {
    chip.addEventListener('click', () => {
      const v = chip.getAttribute('data-min')
      if (v) selectDuration(v)
    })
  }

  els.customMin.addEventListener('change', () => {
    saveJSON(KEYS.customMin, els.customMin.value.trim())
  })

  els.btnDepart.addEventListener('click', onDepart)
  els.btnNotify.addEventListener('click', () => {
    requestNotify()
  })

  els.btnReturnEarly.addEventListener('click', () => {
    if (!session) return
    enterLanded()
    showToast('提前回来也好')
  })

  els.btnCancelAway.addEventListener('click', () => {
    if (session) pushHistory(session.task, '取消')
    goSetup(false)
    showToast('已取消外放')
  })

  els.btnDueLand.addEventListener('click', () => enterLanded())
  els.btnSnoozeDue.addEventListener('click', () => snooze('due'))

  els.btnStartFocus.addEventListener('click', () => {
    beginFocus()
    showToast('开做 25 分钟——做不动也能提前收')
  })
  els.btnSnooze.addEventListener('click', () => snooze('landed'))
  els.btnSwap.addEventListener('click', () => {
    const prev = session?.task || ''
    goSetup(true)
    if (prev) showToast('换一件事，重新写锚点')
  })
  els.btnDone.addEventListener('click', () => {
    if (session) pushHistory(session.task, '收工')
    goSetup(true)
    showToast('好，下次再转场')
  })

  els.btnFocusDone.addEventListener('click', () => {
    if (session) pushHistory(session.task, '完成')
    goSetup(true)
    showToast('这一场告一段落')
  })
  els.btnFocusAbort.addEventListener('click', () => {
    const task = session?.task || ''
    goSetup(false)
    if (task) {
      els.anchorInput.value = task
      updateCount()
    }
    showToast('已结束专注')
  })

  els.btnClearHistory.addEventListener('click', () => {
    history = []
    saveJSON(KEYS.history, history)
    renderHistory()
    showToast('记录已清空')
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !session) return
    if (session.stage === 'away' && Date.now() >= session.endsAt) enterDue()
    else onTick()
  })
}

function init() {
  installKeyboardAssist()
  history = loadJSON(KEYS.history, [])
  if (!Array.isArray(history)) history = []

  const dur = loadJSON(KEYS.duration, { selectedMin: 10, useCustom: false })
  selectedMin = Number(dur.selectedMin) || 10
  useCustom = Boolean(dur.useCustom)
  els.customMin.value = String(loadJSON(KEYS.customMin, '') || '')
  selectDuration(useCustom ? 'custom' : selectedMin)

  setRing(els.ringProgress, 1, 1)
  setRing(els.focusRing, 1, 1)
  updateCount()
  updateNotifyButton()
  renderHistory()
  bind()

  if (!restoreSession()) {
    setStage('setup')
  }
}

init()
