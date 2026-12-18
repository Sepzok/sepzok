/**
 * Official template: ai-rewrite
 *
 * Studio tutorial — sepzok.ai.chatStream
 * --------------------------------------
 * 1) set_meta({ requestedCapabilities: [{ connectionId: 'sepzok-llm',
 *      capabilities: ['chat_completions'] }] })
 * 2) Call sepzok.ai.chatStream({ messages, onDelta, onDone, onError })
 * 3) handle.cancel() stops the stream. Never hardcode API keys / baseURL.
 * 4) Preview may lack chatStream — show a banner and fail honestly.
 *
 * Storage prefix: pocket-ai-rewrite-
 */
const PREFIX = 'pocket-ai-rewrite-'
const KEYS = {
  draft: PREFIX + 'draft',
  tone: PREFIX + 'tone',
  history: PREFIX + 'history',
  seeded: PREFIX + 'seeded',
}

const TONE_HINT = {
  简洁: '语气：简洁有力，删冗余，保留原意。',
  正式: '语气：正式得体，适合对外文案。',
  更口语: '语气：更口语自然，像真人说话。',
}

const SEED_SRC =
  '我们公司最近上线了一个新产品，希望大家可以多多试用一下，有什么问题随时找我们反馈。这个产品能够帮助团队更高效地完成日常工作，并且操作起来也比较简单。'

const SEED_RESULT =
  '我们刚上线一款新产品，欢迎试用。使用中有任何问题，请随时反馈。它能帮团队更高效完成日常工作，操作也很简单。'

const MAX_HISTORY = 12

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

function hasStream() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.ai &&
    typeof sepzok.ai.chatStream === 'function'
  )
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

function seedIfNeeded() {
  const seeded = localStorage.getItem(KEYS.seeded)
  const hasDraft = localStorage.getItem(KEYS.draft) != null
  const hasHist = localStorage.getItem(KEYS.history) != null
  if (seeded === '1' || hasDraft || hasHist) {
    if (seeded === '1') byId('btn-clear-seed').hidden = false
    return false
  }
  saveJSON(KEYS.draft, SEED_SRC)
  saveJSON(KEYS.tone, '简洁')
  saveJSON(KEYS.history, [
    {
      at: Date.now() - 60000,
      tone: '简洁',
      src: SEED_SRC,
      result: SEED_RESULT,
      seed: true,
    },
  ])
  localStorage.setItem(KEYS.seeded, '1')
  byId('btn-clear-seed').hidden = false
  return true
}

let tone = '简洁'
/** @type {{ cancel: function } | null} */
let handle = null
let streaming = false
let resultText = ''

const srcEl = byId('src')
const outEl = byId('out')
const outPlaceholder = byId('out-placeholder')
const btnGo = byId('btn-go')
const btnCancel = byId('btn-cancel')
const btnCopy = byId('btn-copy')
const btnClearHist = byId('btn-clear-hist')
const btnClearSeed = byId('btn-clear-seed')
const histStrip = byId('hist-strip')
const srcCount = byId('src-count')

function syncCount() {
  const n = (srcEl.value || '').length
  srcCount.textContent = n + ' 字'
}

function setResult(text, streamingNow) {
  resultText = text || ''
  outEl.classList.toggle('is-streaming', Boolean(streamingNow))
  if (!resultText) {
    outEl.textContent = ''
    if (outPlaceholder) {
      outEl.appendChild(outPlaceholder)
      outPlaceholder.hidden = false
    }
    btnCopy.disabled = true
    return
  }
  outEl.textContent = resultText
  btnCopy.disabled = false
}

function syncToneChips() {
  document.querySelectorAll('.chip').forEach((chip) => {
    const on = chip.getAttribute('data-tone') === tone
    chip.classList.toggle('is-on', on)
    chip.setAttribute('aria-pressed', on ? 'true' : 'false')
  })
  saveJSON(KEYS.tone, tone)
}

function setBusy(busy) {
  streaming = busy
  btnGo.disabled = busy
  btnCancel.disabled = !busy
  document.querySelectorAll('.chip').forEach((c) => {
    c.disabled = busy
  })
}

function loadHistory() {
  const list = loadJSON(KEYS.history, [])
  return Array.isArray(list) ? list : []
}

function saveHistory(list) {
  saveJSON(KEYS.history, list.slice(0, MAX_HISTORY))
}

function renderHistory() {
  const list = loadHistory()
  histStrip.textContent = ''
  if (!list.length) {
    const empty = document.createElement('p')
    empty.className = 'hist-empty'
    empty.textContent = '尚无记录。润色完成后会出现在此条带。'
    histStrip.appendChild(empty)
    return
  }
  list.forEach((item, index) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'hist-card'
    btn.setAttribute('data-index', String(index))

    const toneEl = document.createElement('span')
    toneEl.className = 'hist-tone'
    toneEl.textContent = (item.tone || '润色') + (item.seed ? ' · 示例' : ' · 恢复')

    const preview = document.createElement('span')
    preview.className = 'hist-preview'
    preview.textContent = item.result || item.src || ''

    btn.appendChild(toneEl)
    btn.appendChild(preview)
    btn.addEventListener('click', () => {
      if (streaming) return
      srcEl.value = item.src || ''
      syncCount()
      saveJSON(KEYS.draft, srcEl.value)
      if (item.tone && TONE_HINT[item.tone]) {
        tone = item.tone
        syncToneChips()
      }
      setResult(item.result || '', false)
      setStatus('已载入历史条目', 'ok')
    })
    histStrip.appendChild(btn)
  })
}

function pushHistory(entry) {
  const list = loadHistory().filter((x) => !x.seed)
  list.unshift({
    at: Date.now(),
    tone: entry.tone,
    src: entry.src,
    result: entry.result,
  })
  saveHistory(list)
  renderHistory()
}

function buildPrompt(src, selectedTone) {
  const hint = TONE_HINT[selectedTone] || TONE_HINT['简洁']
  return (
    '请润色以下中文，保持原意。' +
    hint +
    '只输出润色后的正文，不要解释：\n\n' +
    src
  )
}

installKeyboardAssist()
seedIfNeeded()

tone = loadJSON(KEYS.tone, '简洁') || '简洁'
if (!TONE_HINT[tone]) tone = '简洁'

srcEl.value = loadJSON(KEYS.draft, '') || ''
syncCount()
syncToneChips()

const hist0 = loadHistory()[0]
if (hist0 && hist0.result) {
  setResult(hist0.result, false)
} else {
  setResult('', false)
}
renderHistory()
setStatus('就绪')

if (!hasStream()) {
  showApiBanner(
    '请配对网关并授权 chat_completions，以使用 sepzok.ai.chatStream。请勿在应用内硬编码 API Key。',
  )
  setStatus('API 不可用', 'error')
}

srcEl.addEventListener('input', () => {
  syncCount()
  saveJSON(KEYS.draft, srcEl.value)
})

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    if (streaming) return
    const next = chip.getAttribute('data-tone')
    if (!next || !TONE_HINT[next]) return
    tone = next
    syncToneChips()
  })
})

btnGo.addEventListener('click', () => {
  const src = srcEl.value.trim()
  if (!src) {
    setStatus('请先输入原文', 'error')
    return
  }
  saveJSON(KEYS.draft, src)
  if (!hasStream()) {
    setStatus('无 sepzok.ai.chatStream', 'error')
    return
  }

  setResult('', true)
  setBusy(true)
  setStatus('润色中…', 'busy')

  handle = sepzok.ai.chatStream({
    messages: [{ role: 'user', content: buildPrompt(src, tone) }],
    onDelta: (t) => {
      setResult(resultText + (t || ''), true)
    },
    onDone: () => {
      setBusy(false)
      handle = null
      const text = resultText.trim()
      if (!text) {
        setStatus('返回为空', 'error')
        setResult('', false)
        return
      }
      setResult(text, false)
      pushHistory({ tone: tone, src: src, result: text })
      setStatus('完成', 'ok')
    },
    onError: (e) => {
      setBusy(false)
      handle = null
      setStatus(e || '流式错误', 'error')
      outEl.classList.remove('is-streaming')
    },
  })
})

btnCancel.addEventListener('click', () => {
  if (handle && typeof handle.cancel === 'function') {
    handle.cancel()
    handle = null
  }
  setBusy(false)
  outEl.classList.remove('is-streaming')
  setStatus('已取消', 'error')
})

btnCopy.addEventListener('click', async () => {
  const ok = await copyText(resultText.trim())
  setStatus(ok ? '已复制结果' : '复制失败', ok ? 'ok' : 'error')
})

btnClearHist.addEventListener('click', () => {
  saveHistory([])
  renderHistory()
  setStatus('历史已清空', 'ok')
})

btnClearSeed.addEventListener('click', () => {
  if (streaming) return
  localStorage.removeItem(KEYS.seeded)
  localStorage.removeItem(KEYS.draft)
  localStorage.removeItem(KEYS.history)
  localStorage.removeItem(KEYS.tone)
  srcEl.value = ''
  tone = '简洁'
  syncCount()
  syncToneChips()
  setResult('', false)
  renderHistory()
  btnClearSeed.hidden = true
  setStatus('已清除示例', 'ok')
})
