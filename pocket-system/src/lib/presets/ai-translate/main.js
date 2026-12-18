/**
 * Official template: ai-translate
 *
 * sepzok.translate({ text, from, to }) → { text }
 * Capability: sepzok-translate / translate
 *
 * Storage prefix: pocket-ai-translate-
 */
const PREFIX = 'pocket-ai-translate-'
const KEYS = {
  draft: PREFIX + 'draft',
  result: PREFIX + 'result',
  dir: PREFIX + 'dir',
  seeded: PREFIX + 'seeded',
}

const TRANSLATE_MAX_CHARS = 400
const MSG_UNAVAILABLE = '现在不能翻译。'
const MSG_TOO_LONG = '这段文字太长，请缩短后再译。'
const MSG_EMPTY = '请先输入要翻译的内容。'
const MSG_FAILED = '翻译失败，请再试一次。'

const SEED_SRC = '今天天气很好，适合出去走走，顺便把上周拖着的邮件回复掉。'
const SEED_RESULT =
  "It's a lovely day for a walk — and a good chance to finally reply to those emails from last week."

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

function hasSepzokTranslate() {
  return typeof sepzok !== 'undefined' && typeof sepzok.translate === 'function'
}

function extractTranslation(result) {
  const text = result && typeof result.text === 'string' ? result.text.trim() : ''
  return text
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
  const hasResult = localStorage.getItem(KEYS.result) != null
  if (seeded === '1' || hasDraft || hasResult) {
    if (seeded === '1') byId('btn-clear-seed').hidden = false
    return
  }
  saveJSON(KEYS.draft, SEED_SRC)
  saveJSON(KEYS.result, SEED_RESULT)
  saveJSON(KEYS.dir, 'zh-en')
  localStorage.setItem(KEYS.seeded, '1')
  byId('btn-clear-seed').hidden = false
}

/** @type {'zh-en' | 'en-zh'} */
let dir = 'zh-en'
let busy = false
let resultText = ''
let requestId = 0

const srcEl = byId('src')
const outEl = byId('out')
const outPlaceholder = byId('out-placeholder')
const bilingual = byId('bilingual')
const srcLang = byId('src-lang')
const outLang = byId('out-lang')
const srcCount = byId('src-count')
const btnZhEn = byId('dir-zh-en')
const btnEnZh = byId('dir-en-zh')
const btnSwap = byId('btn-swap')
const btnGo = byId('btn-go')
const btnCancel = byId('btn-cancel')
const btnClear = byId('btn-clear')
const btnCopy = byId('btn-copy')
const btnClearSeed = byId('btn-clear-seed')

function syncCount() {
  srcCount.textContent = (srcEl.value || '').length + ' 字'
}

function setResult(text, isBusy) {
  resultText = text || ''
  outEl.classList.toggle('is-busy', Boolean(isBusy) && !resultText)
  if (!resultText) {
    outEl.textContent = ''
    if (outPlaceholder) {
      outEl.appendChild(outPlaceholder)
      outPlaceholder.hidden = false
    }
    btnCopy.disabled = true
    if (!isBusy) saveJSON(KEYS.result, '')
    return
  }
  outEl.textContent = resultText
  btnCopy.disabled = false
  saveJSON(KEYS.result, resultText)
}

function syncDirection() {
  const zhToEn = dir === 'zh-en'
  btnZhEn.classList.toggle('is-on', zhToEn)
  btnEnZh.classList.toggle('is-on', !zhToEn)
  btnZhEn.setAttribute('aria-pressed', zhToEn ? 'true' : 'false')
  btnEnZh.setAttribute('aria-pressed', zhToEn ? 'false' : 'true')
  srcLang.textContent = zhToEn ? '中文' : 'English'
  outLang.textContent = zhToEn ? '英文' : '中文'
  srcEl.placeholder = zhToEn ? '输入中文原文…' : 'Enter English source…'
  saveJSON(KEYS.dir, dir)
}

function setBusy(on) {
  busy = on
  btnGo.disabled = on
  btnGo.classList.toggle('is-busy', on)
  btnCancel.disabled = !on
  btnSwap.disabled = on
  btnZhEn.disabled = on
  btnEnZh.disabled = on
  btnClear.disabled = on
  bilingual.classList.toggle('is-busy', on)
}

installKeyboardAssist()
seedIfNeeded()

dir = loadJSON(KEYS.dir, 'zh-en') || 'zh-en'
if (dir !== 'zh-en' && dir !== 'en-zh') dir = 'zh-en'

srcEl.value = loadJSON(KEYS.draft, '') || ''
syncCount()
syncDirection()
setResult(loadJSON(KEYS.result, '') || '', false)
setStatus('就绪')

srcEl.addEventListener('input', () => {
  syncCount()
  saveJSON(KEYS.draft, srcEl.value)
})

btnZhEn.addEventListener('click', () => {
  if (busy) return
  dir = 'zh-en'
  syncDirection()
})

btnEnZh.addEventListener('click', () => {
  if (busy) return
  dir = 'en-zh'
  syncDirection()
})

btnSwap.addEventListener('click', () => {
  if (busy) return
  const left = srcEl.value
  const right = resultText
  srcEl.value = right
  setResult(left, false)
  dir = dir === 'zh-en' ? 'en-zh' : 'zh-en'
  syncDirection()
  syncCount()
  saveJSON(KEYS.draft, srcEl.value)
  setStatus('已交换两侧并切换方向', 'ok')
})

btnClear.addEventListener('click', () => {
  if (busy) return
  srcEl.value = ''
  setResult('', false)
  syncCount()
  saveJSON(KEYS.draft, '')
  setStatus('已清空')
})

btnCopy.addEventListener('click', async () => {
  const ok = await copyText(resultText.trim())
  setStatus(ok ? '已复制译文' : '复制失败', ok ? 'ok' : 'error')
})

btnCancel.addEventListener('click', () => {
  if (!busy) return
  requestId += 1
  setBusy(false)
  outEl.classList.remove('is-busy')
  setStatus('已取消（忽略后续返回）', 'error')
})

btnClearSeed.addEventListener('click', () => {
  if (busy) return
  localStorage.removeItem(KEYS.seeded)
  localStorage.removeItem(KEYS.draft)
  localStorage.removeItem(KEYS.result)
  localStorage.removeItem(KEYS.dir)
  srcEl.value = ''
  dir = 'zh-en'
  syncCount()
  syncDirection()
  setResult('', false)
  btnClearSeed.hidden = true
  setStatus('已清除示例', 'ok')
})

btnGo.addEventListener('click', async () => {
  const src = srcEl.value.trim()
  if (!src) {
    setStatus(MSG_EMPTY, 'error')
    return
  }
  if (src.length > TRANSLATE_MAX_CHARS) {
    setStatus(MSG_TOO_LONG, 'error')
    return
  }
  saveJSON(KEYS.draft, src)
  if (!hasSepzokTranslate()) {
    setStatus(MSG_UNAVAILABLE, 'error')
    return
  }

  const myId = ++requestId
  setBusy(true)
  setResult('', true)
  setStatus('翻译中…', 'busy')
  try {
    const result = await sepzok.translate({
      text: src,
      from: dir === 'zh-en' ? 'zh' : 'en',
      to: dir === 'zh-en' ? 'en' : 'zh',
    })
    if (myId !== requestId) return
    const text = extractTranslation(result)
    if (!text) {
      setResult('', false)
      setStatus(MSG_FAILED, 'error')
      return
    }
    setResult(text, false)
    setStatus('完成', 'ok')
  } catch (e) {
    if (myId !== requestId) return
    setResult('', false)
    setStatus(e instanceof Error && e.message ? e.message : MSG_FAILED, 'error')
  } finally {
    if (myId === requestId) setBusy(false)
  }
})
