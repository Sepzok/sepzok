/**
 * Official template: ai-summarize
 *
 * Studio tutorial — sepzok.ai.chat (one-shot)
 * -------------------------------------------
 * 1) set_meta({ requestedCapabilities: [{ connectionId: 'sepzok-llm',
 *      capabilities: ['chat_completions'] }] })
 * 2) const result = await sepzok.ai.chat({ messages: [...] })
 * 3) Read choices from result?.result?.data ?? result?.data ?? result
 * 4) Never hardcode API keys. Show a banner when sepzok.ai.chat is missing.
 *
 * Storage prefix: pocket-ai-summarize-
 */
const PREFIX = 'pocket-ai-summarize-'
const KEYS = {
  draft: PREFIX + 'draft',
  history: PREFIX + 'history',
  seeded: PREFIX + 'seeded',
}

const MAX_HISTORY = 10

const SEED_SRC =
  '周一例会纪要：产品确认本周四前交付登录页改版；设计需补齐空态插图；研发负责接口联调。营销计划周五发内测邀请。风险：插图若延迟，则先上线占位图。下一步：明日上午对齐视觉验收清单。'

const SEED_BULLETS = [
  '登录页改版目标：本周四前交付。',
  '设计需补齐空态插图；延期则先用占位图。',
  '研发负责接口联调。',
  '营销周五发出内测邀请。',
  '明日上午对齐视觉验收清单。',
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
  el.classList.toggle('busy', kind === 'busy')
  const pulse = byId('pulse')
  if (pulse) pulse.hidden = kind !== 'busy'
}

function showApiBanner(msg) {
  const el = byId('api-banner')
  const body = byId('api-banner-body')
  if (!el) return
  el.hidden = !msg
  if (body) body.textContent = msg || ''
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
    return false
  }
}

function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vvh', window.innerHeight + 'px')
      root.style.setProperty('--vv-offset-top', '0px')
      return
    }
    root.style.setProperty('--vvh', vv.height + 'px')
    root.style.setProperty('--vv-offset-top', vv.offsetTop + 'px')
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

function hasChat() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.ai &&
    typeof sepzok.ai.chat === 'function'
  )
}

function extractAssistant(result) {
  const data = result?.result?.data ?? result?.data ?? result
  const choice = data?.choices?.[0]?.message?.content
  if (typeof choice === 'string' && choice.trim()) return choice.trim()
  if (typeof data === 'string' && data.trim()) return data.trim()
  return ''
}

function parseBullets(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  const bullets = []
  for (const line of lines) {
    const m = line.match(/^(?:[-*•]|[\d]+[.)、])\s*(.+)$/)
    if (m && m[1]) {
      bullets.push(m[1].trim())
    }
  }
  if (bullets.length) return bullets

  const chunks = String(text || '')
    .replace(/([。！？.!?])\s*/g, '$1\n')
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s.length > 4)
  if (chunks.length >= 2) return chunks.slice(0, 8)
  return text ? [String(text).trim()] : []
}

async function copyText(text) {
  if (!text) return false
  try {
    if (typeof sepzok !== 'undefined' && sepzok.clipboard && typeof sepzok.clipboard.write === 'function') {
      await sepzok.clipboard.write({ text: text })
      return true
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

function formatTime(ts) {
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function seedIfNeeded() {
  const seeded = localStorage.getItem(KEYS.seeded)
  const hasDraft = localStorage.getItem(KEYS.draft) != null
  const hasHist = localStorage.getItem(KEYS.history) != null
  if (seeded === '1' || hasDraft || hasHist) {
    if (seeded === '1') byId('btn-clear-seed').hidden = false
    return
  }
  saveJSON(KEYS.draft, SEED_SRC)
  saveJSON(KEYS.history, [
    {
      at: Date.now() - 120000,
      src: SEED_SRC,
      srcPreview: SEED_SRC.slice(0, 80),
      bullets: SEED_BULLETS,
      raw: SEED_BULLETS.map((b) => '- ' + b).join('\n'),
      seed: true,
    },
  ])
  localStorage.setItem(KEYS.seeded, '1')
  byId('btn-clear-seed').hidden = false
}

const srcEl = byId('src')
const cardsEl = byId('cards')
const cardsEmpty = byId('cards-empty')
const skeleton = byId('skeleton')
const srcCount = byId('src-count')
const btnGo = byId('btn-go')
const btnCancel = byId('btn-cancel')
const btnClearSrc = byId('btn-clear-src')
const btnCopy = byId('btn-copy')
const btnClearRecent = byId('btn-clear-recent')
const btnClearSeed = byId('btn-clear-seed')
const recentList = byId('recent-list')

/** @type {string[]} */
let currentBullets = []
let busy = false
let requestId = 0

function syncCount() {
  srcCount.textContent = (srcEl.value || '').length + ' 字'
}

function setSkeleton(on) {
  if (skeleton) skeleton.hidden = !on
  if (on) {
    cardsEl.hidden = true
  } else {
    cardsEl.hidden = false
  }
}

function renderCards(bullets) {
  currentBullets = Array.isArray(bullets) ? bullets : []
  cardsEl.textContent = ''
  cardsEl.hidden = false
  if (skeleton) skeleton.hidden = true
  if (!currentBullets.length) {
    if (cardsEmpty) {
      cardsEl.appendChild(cardsEmpty)
      cardsEmpty.hidden = false
    }
    btnCopy.disabled = true
    return
  }
  currentBullets.forEach((text, i) => {
    const card = document.createElement('article')
    card.className = 'card'
    card.style.animationDelay = i * 40 + 'ms'

    const num = document.createElement('div')
    num.className = 'card-num'
    num.textContent = String(i + 1).padStart(2, '0')

    const body = document.createElement('p')
    body.className = 'card-body'
    body.textContent = text

    card.appendChild(num)
    card.appendChild(body)
    cardsEl.appendChild(card)
  })
  btnCopy.disabled = false
}

function loadHistory() {
  const list = loadJSON(KEYS.history, [])
  return Array.isArray(list) ? list : []
}

function saveHistory(list) {
  saveJSON(KEYS.history, list.slice(0, MAX_HISTORY))
}

function renderRecent() {
  const list = loadHistory()
  recentList.textContent = ''
  if (!list.length) {
    const li = document.createElement('li')
    li.className = 'recent-empty'
    li.textContent = '还没有保存的摘要。'
    recentList.appendChild(li)
    return
  }
  list.forEach((item, index) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'recent-item'
    btn.setAttribute('data-index', String(index))

    const time = document.createElement('span')
    time.className = 'recent-time'
    time.textContent =
      formatTime(item.at) +
      ' · ' +
      (item.bullets?.length || 0) +
      ' 条' +
      (item.seed ? ' · 示例' : '')

    const preview = document.createElement('span')
    preview.className = 'recent-preview'
    preview.textContent = (item.bullets || []).join(' / ') || item.srcPreview || ''

    btn.appendChild(time)
    btn.appendChild(preview)
    btn.addEventListener('click', () => {
      if (busy) return
      if (item.src) {
        srcEl.value = item.src
        syncCount()
        saveJSON(KEYS.draft, srcEl.value)
      }
      renderCards(item.bullets || [])
      setStatus('已载入最近摘要', 'ok')
    })
    li.appendChild(btn)
    recentList.appendChild(li)
  })
}

function pushHistory(entry) {
  const list = loadHistory().filter((x) => !x.seed)
  list.unshift({
    at: Date.now(),
    src: entry.src,
    srcPreview: entry.src.slice(0, 80),
    bullets: entry.bullets,
    raw: entry.raw,
  })
  saveHistory(list)
  renderRecent()
}

function setBusy(on) {
  busy = on
  btnGo.disabled = on
  btnGo.classList.toggle('is-busy', on)
  btnCancel.disabled = !on
  btnClearSrc.disabled = on
}

installKeyboardAssist()
seedIfNeeded()

srcEl.value = loadJSON(KEYS.draft, '') || ''
syncCount()

const history = loadHistory()
if (history[0]?.bullets?.length) {
  renderCards(history[0].bullets)
} else {
  renderCards([])
}
renderRecent()
setStatus('就绪')

if (!hasChat()) {
  showApiBanner(
    '请配对网关并授权 chat_completions，以使用 sepzok.ai.chat。请勿在应用内硬编码 API Key。',
  )
  setStatus('API 不可用', 'error')
}

srcEl.addEventListener('input', () => {
  syncCount()
  saveJSON(KEYS.draft, srcEl.value)
})

btnClearSrc.addEventListener('click', () => {
  if (busy) return
  srcEl.value = ''
  syncCount()
  saveJSON(KEYS.draft, '')
  setStatus('原文已清空')
})

btnCopy.addEventListener('click', async () => {
  const text = currentBullets.map((b, i) => i + 1 + '. ' + b).join('\n')
  const ok = await copyText(text)
  setStatus(ok ? '已复制要点' : '复制失败', ok ? 'ok' : 'error')
})

btnClearRecent.addEventListener('click', () => {
  saveHistory([])
  renderRecent()
  setStatus('记录已清空', 'ok')
})

btnCancel.addEventListener('click', () => {
  if (!busy) return
  requestId += 1
  setBusy(false)
  setSkeleton(false)
  setStatus('已取消（忽略后续返回）', 'error')
})

btnClearSeed.addEventListener('click', () => {
  if (busy) return
  localStorage.removeItem(KEYS.seeded)
  localStorage.removeItem(KEYS.draft)
  localStorage.removeItem(KEYS.history)
  srcEl.value = ''
  syncCount()
  renderCards([])
  renderRecent()
  btnClearSeed.hidden = true
  setStatus('已清除示例', 'ok')
})

btnGo.addEventListener('click', async () => {
  const src = srcEl.value.trim()
  if (!src) {
    setStatus('请先粘贴长文', 'error')
    return
  }
  saveJSON(KEYS.draft, src)
  if (!hasChat()) {
    setStatus('无 sepzok.ai.chat', 'error')
    return
  }

  const myId = ++requestId
  setBusy(true)
  setSkeleton(true)
  setStatus('摘要中…', 'busy')
  try {
    const result = await sepzok.ai.chat({
      messages: [
        {
          role: 'user',
          content:
            '将下文总结为 3-6 条中文要点。每行一条，以「- 」开头，只输出列表，不要前言或结语：\n\n' +
            src,
        },
      ],
    })
    if (myId !== requestId) return
    const raw = extractAssistant(result)
    if (!raw) {
      setSkeleton(false)
      setStatus('返回为空', 'error')
      return
    }
    const bullets = parseBullets(raw)
    renderCards(bullets)
    pushHistory({ src: src, bullets: bullets, raw: raw })
    setStatus('完成 · ' + bullets.length + ' 条要点', 'ok')
  } catch (e) {
    if (myId !== requestId) return
    setSkeleton(false)
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  } finally {
    if (myId === requestId) setBusy(false)
  }
})
