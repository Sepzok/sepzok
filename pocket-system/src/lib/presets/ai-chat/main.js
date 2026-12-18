/**
 * Official template: ai-chat
 *
 * Multi-turn chat via host LLM (sepzok-llm). Prefer sepzok.ai.chatStream;
 * fall back to sepzok.ai.chat / capability.invoke. New chat archives via
 * sepzok.harness.archiveSession when available. Never hardcode API keys.
 *
 * Storage: pocket-ai-chat-messages · pocket-ai-chat-session-meta
 */
const KEY = 'pocket-ai-chat-messages'
const META_KEY = 'pocket-ai-chat-session-meta'
const SEEDED_KEY = 'pocket-ai-chat-seeded'

const SEED_MESSAGES = [
  {
    role: 'assistant',
    content:
      '你好。我是经宿主网关调用的对话助手。配对网关并授权后，即可开始多轮对话。下方可点建议，或直接输入。',
    seed: true,
  },
]

const statusEl = document.getElementById('status')
const pulseEl = document.getElementById('pulse')
const messagesEl = document.getElementById('messages')
const form = document.getElementById('form')
const input = document.getElementById('input')
const btnSend = document.getElementById('btn-send')
const btnCancel = document.getElementById('btn-cancel')
const btnClear = document.getElementById('btn-clear')
const btnClearSeed = document.getElementById('btn-clear-seed')
const btnAlbum = document.getElementById('btn-album')
const btnCamera = document.getElementById('btn-camera')
const albumInput = document.getElementById('album-input')
const cameraInput = document.getElementById('camera-input')
const draftThumbsEl = document.getElementById('draft-thumbs')
const suggestEl = document.getElementById('suggest')
const apiBanner = document.getElementById('api-banner')
const apiBannerBody = document.getElementById('api-banner-body')

const MAX_IMAGES = 4
const MAX_IMAGE_BYTES = 4 * 1024 * 1024

/** @type {{ role: string, content: string, seed?: boolean, images?: { mime: string, dataUrl: string, name?: string }[], streaming?: boolean }[]} */
let messages = []
/** @type {{ mime: string, dataUrl: string, name?: string }[]} */
let draftImages = []
/** @type {{ sessionId: string, analyzedThrough: number }} */
let sessionMeta = { sessionId: '', analyzedThrough: 0 }
/** @type {{ usage?: { promptTokens: number, completionTokens: number, totalTokens: number, costCny?: number }, model?: string, providerId?: string }} */
let sessionStat = {}
/** @type {{ cancel: function } | null} */
let streamHandle = null
let streaming = false
let requestId = 0

function setStatus(text, kind) {
  statusEl.textContent = text || ''
  statusEl.classList.toggle('error', kind === 'error')
  statusEl.classList.toggle('ok', kind === 'ok')
  statusEl.classList.toggle('busy', kind === 'busy')
  if (pulseEl) pulseEl.hidden = kind !== 'busy'
}

function showApiBanner(msg) {
  if (!apiBanner) return
  apiBanner.hidden = !msg
  if (apiBannerBody) apiBannerBody.textContent = msg || ''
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
      t.scrollIntoView({ block: 'end', inline: 'nearest', behavior: 'smooth' })
    }, 120)
  })
}

function hasStream() {
  return (
    typeof window.sepzok !== 'undefined' &&
    window.sepzok.ai &&
    typeof window.sepzok.ai.chatStream === 'function'
  )
}

function hasChat() {
  return (
    typeof window.sepzok !== 'undefined' &&
    window.sepzok.ai &&
    typeof window.sepzok.ai.chat === 'function'
  )
}

function hasCapability() {
  return (
    typeof window.sepzok !== 'undefined' &&
    window.sepzok.capability &&
    typeof window.sepzok.capability.invoke === 'function'
  )
}

function hasAi() {
  return hasStream() || hasChat() || hasCapability()
}

function loadMeta() {
  try {
    const raw = localStorage.getItem(META_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (
      parsed &&
      typeof parsed.sessionId === 'string' &&
      typeof parsed.analyzedThrough === 'number'
    ) {
      sessionMeta = {
        sessionId: parsed.sessionId,
        analyzedThrough: Math.max(0, parsed.analyzedThrough),
      }
      return
    }
  } catch {
    /* ignore */
  }
  sessionMeta = { sessionId: '', analyzedThrough: 0 }
}

function saveMeta() {
  localStorage.setItem(META_KEY, JSON.stringify(sessionMeta))
}

function rememberStat(result) {
  if (!result || typeof result !== 'object') return
  const usage = result.usage || result.result?.usage
  if (usage && typeof usage === 'object') {
    const add = (a, b) => (Number(a) || 0) + (Number(b) || 0)
    const prev = sessionStat.usage || {}
    sessionStat.usage = {
      promptTokens: add(prev.promptTokens, usage.promptTokens),
      completionTokens: add(prev.completionTokens, usage.completionTokens),
      totalTokens: add(prev.totalTokens, usage.totalTokens),
      ...(usage.costCny != null || prev.costCny != null
        ? { costCny: add(prev.costCny, usage.costCny) }
        : {}),
    }
  }
  const model = result.model || result.result?.model
  if (typeof model === 'string' && model.trim()) sessionStat.model = model.trim()
  const providerId = result.providerId || result.result?.providerId
  if (typeof providerId === 'string' && providerId.trim()) {
    sessionStat.providerId = providerId.trim()
  }
}

function seedIfNeeded() {
  const seeded = localStorage.getItem(SEEDED_KEY)
  const raw = localStorage.getItem(KEY)
  if (seeded === '1' || raw != null) {
    if (seeded === '1') btnClearSeed.hidden = false
    return
  }
  messages = SEED_MESSAGES.map((m) => ({ ...m }))
  localStorage.setItem(KEY, JSON.stringify(messages))
  localStorage.setItem(SEEDED_KEY, '1')
  btnClearSeed.hidden = false
}

function load() {
  seedIfNeeded()
  try {
    const raw = localStorage.getItem(KEY)
    messages = raw ? JSON.parse(raw) : []
    if (!Array.isArray(messages)) messages = []
  } catch {
    messages = []
  }
  loadMeta()
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(messages))
}

function persistableMessages() {
  return messages
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && !m.seed)
    .map((m) => ({ role: m.role, content: m.content }))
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

function autoResizeInput() {
  input.style.height = 'auto'
  input.style.height = Math.min(input.scrollHeight, 140) + 'px'
}

function scrollToBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight
}

/** @type {{ setDisabled: (on: boolean) => void } | null} */
let voiceInput = null

function setBusy(on) {
  streaming = on
  btnSend.disabled = on || (!input.value.trim() && !draftImages.length)
  btnCancel.disabled = !on
  input.disabled = on
  if (btnAlbum) btnAlbum.disabled = on
  if (btnCamera) btnCamera.disabled = on
  if (voiceInput) voiceInput.setDisabled(on)
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('读取图片失败'))
    }
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

async function filesToImages(fileList, maxCount) {
  const files = Array.from(fileList || []).filter((f) =>
    String(f.type || '').startsWith('image/'),
  )
  if (!files.length) return []
  const out = []
  for (const file of files.slice(0, maxCount)) {
    if (
      file.type === 'image/heic' ||
      file.type === 'image/heif' ||
      /\.heic$/i.test(file.name || '')
    ) {
      throw new Error('暂不支持 HEIC/HEIF，请改用 JPG 或 PNG')
    }
    if (file.size === 0) {
      throw new Error('图片文件为空，请重试')
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('图片过大（超过约 4MB）')
    }
    const dataUrl = await readFileAsDataUrl(file)
    if (!/^data:image\//i.test(dataUrl) || !/;base64,/i.test(dataUrl)) {
      throw new Error('图片无效')
    }
    out.push({
      mime: file.type || 'image/jpeg',
      dataUrl,
      name: file.name || undefined,
    })
  }
  return out
}

function renderDraftThumbs() {
  if (!draftThumbsEl) return
  draftThumbsEl.innerHTML = ''
  draftThumbsEl.hidden = !draftImages.length
  draftImages.forEach((img, idx) => {
    const wrap = document.createElement('div')
    wrap.className = 'draft-thumb-wrap'
    const el = document.createElement('img')
    el.className = 'draft-thumb'
    el.src = img.dataUrl
    el.alt = ''
    const rm = document.createElement('button')
    rm.type = 'button'
    rm.className = 'draft-thumb-remove'
    rm.textContent = '×'
    rm.setAttribute('aria-label', '移除图片')
    rm.addEventListener('click', () => {
      draftImages = draftImages.filter((_, i) => i !== idx)
      renderDraftThumbs()
      syncSendEnabled()
    })
    wrap.appendChild(el)
    wrap.appendChild(rm)
    draftThumbsEl.appendChild(wrap)
  })
}

function syncSendEnabled() {
  if (streaming) return
  btnSend.disabled = !input.value.trim() && !draftImages.length
}

async function pickViaInput(inputEl, mode) {
  // Light-app iframe: host permissionRpc usually unavailable; Android shell
  // WebView onShowFileChooser + capture still opens album/camera.
  // Host Studio composers call requestHostPermission before click.
  inputEl.value = ''
  if (mode === 'camera') {
    inputEl.setAttribute('capture', 'environment')
    inputEl.removeAttribute('multiple')
  } else {
    inputEl.removeAttribute('capture')
    inputEl.setAttribute('multiple', '')
  }
  const files = await new Promise((resolve) => {
    let settled = false
    const done = (list) => {
      if (settled) return
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      resolve(list)
    }
    const onChange = () => done(inputEl.files ? Array.from(inputEl.files) : [])
    const onFocus = () => {
      // Android WebView often fires focus before change; wait before cancel.
      window.setTimeout(() => {
        if (!settled) done([])
      }, 1500)
    }
    inputEl.addEventListener('change', onChange, { once: true })
    window.addEventListener('focus', onFocus, { once: true })
    inputEl.click()
  })
  const remain = MAX_IMAGES - draftImages.length
  if (remain <= 0) {
    setStatus('最多附带 4 张图片', 'error')
    return
  }
  const picked = await filesToImages(files, remain)
  if (!picked.length) return
  draftImages = draftImages.concat(picked).slice(0, MAX_IMAGES)
  renderDraftThumbs()
  syncSendEnabled()
  setStatus('已添加图片', 'ok')
}

function syncSuggest() {
  const onlySeed =
    messages.length > 0 && messages.every((m) => m.seed || !m.content)
  const empty = !messages.length
  suggestEl.hidden = !(empty || onlySeed) || streaming
}

function render() {
  messagesEl.innerHTML = ''
  if (!messages.length) {
    const empty = document.createElement('div')
    empty.className = 'bubble empty'
    const title = document.createElement('strong')
    title.textContent = '还没有消息'
    const line = document.createElement('span')
    line.textContent =
      '配对网关并授权 chat_completions 后开始对话。也可点下方建议。'
    empty.appendChild(title)
    empty.appendChild(document.createElement('br'))
    empty.appendChild(line)
    messagesEl.appendChild(empty)
    syncSuggest()
    return
  }

  messages.forEach((m, index) => {
    const row = document.createElement('div')
    row.className = 'row ' + (m.role === 'user' ? 'user' : 'assistant')

    const bubble = document.createElement('div')
    bubble.className = 'bubble'
    if (m.images && m.images.length) {
      const thumbs = document.createElement('div')
      thumbs.className = 'msg-thumbs'
      m.images.forEach((img) => {
        const el = document.createElement('img')
        el.className = 'msg-thumb'
        el.src = img.dataUrl
        el.alt = ''
        thumbs.appendChild(el)
      })
      bubble.appendChild(thumbs)
    }
    if (m.content) {
      const text = document.createElement('div')
      text.textContent = m.content
      bubble.appendChild(text)
    }
    if (m.streaming) bubble.classList.add('is-streaming')
    row.appendChild(bubble)

    if (m.role === 'assistant' && m.content && !m.streaming) {
      const actions = document.createElement('div')
      actions.className = 'bubble-actions'
      const copyBtn = document.createElement('button')
      copyBtn.type = 'button'
      copyBtn.className = 'btn-mini'
      copyBtn.textContent = '复制'
      copyBtn.addEventListener('click', async () => {
        const ok = await copyText(m.content)
        setStatus(ok ? '已复制' : '复制失败', ok ? 'ok' : 'error')
      })
      actions.appendChild(copyBtn)
      row.appendChild(actions)
    }

    row.dataset.index = String(index)
    messagesEl.appendChild(row)
  })

  syncSuggest()
  scrollToBottom()
}

function extractAssistant(result) {
  const data = result?.result?.data ?? result?.data ?? result
  const choice = data?.choices?.[0]?.message?.content
  if (typeof choice === 'string' && choice.trim()) return choice.trim()
  if (typeof data === 'string') return data
  return JSON.stringify(data, null, 2)
}

function buildBodyMessages() {
  return messages
    .filter((m) => !m.seed && !m.streaming)
    .map((m) => {
      const images = Array.isArray(m.images) ? m.images : []
      if (!images.length) {
        return { role: m.role, content: m.content || '' }
      }
      const parts = []
      const text = String(m.content || '').trim()
      if (text) parts.push({ type: 'text', text })
      images.forEach((img) => {
        if (img && img.dataUrl) {
          parts.push({
            type: 'image_url',
            image_url: { url: img.dataUrl },
          })
        }
      })
      if (!parts.length) parts.push({ type: 'text', text: '' })
      // Host prepareMessagesForLlm keeps images on vision models; others error.
      return { role: m.role, content: parts }
    })
}

async function sendOneshot(payload) {
  if (hasChat()) {
    return window.sepzok.ai.chat(payload)
  }
  return window.sepzok.capability.invoke('sepzok-llm', 'chat_completions', {
    body: payload,
  })
}

async function send() {
  const text = input.value.trim()
  const images = draftImages.slice()
  if ((!text && !images.length) || streaming) return
  if (!hasAi()) {
    setStatus('当前环境无 sepzok.ai / capability（请配对网关并授权）。', 'error')
    return
  }

  // Drop seed-only greeting once the user starts chatting
  if (messages.length && messages.every((m) => m.seed)) {
    messages = []
  }

  messages.push({
    role: 'user',
    content: text || '（见附图）',
    images: images.length ? images : undefined,
  })
  input.value = ''
  draftImages = []
  renderDraftThumbs()
  autoResizeInput()
  save()

  const assistant = { role: 'assistant', content: '', streaming: true }
  messages.push(assistant)
  render()
  setBusy(true)
  setStatus(
    images.length
      ? '正在识图 / 生成…'
      : hasStream()
        ? '生成中…'
        : '正在请求…',
    'busy',
  )

  const body = { messages: buildBodyMessages() }
  const myId = ++requestId

  if (hasStream()) {
    streamHandle = window.sepzok.ai.chatStream({
      messages: body.messages,
      onDelta: (t) => {
        if (myId !== requestId) return
        assistant.content += t || ''
        render()
      },
      onDone: () => {
        if (myId !== requestId) return
        assistant.streaming = false
        assistant.content = (assistant.content || '').trim()
        streamHandle = null
        setBusy(false)
        if (!assistant.content) {
          messages.pop()
          save()
          render()
          setStatus('返回为空', 'error')
          return
        }
        save()
        render()
        setStatus('已回复', 'ok')
      },
      onError: (e) => {
        if (myId !== requestId) return
        assistant.streaming = false
        streamHandle = null
        setBusy(false)
        messages.pop()
        save()
        render()
        setStatus(e || '流式错误', 'error')
      },
    })
    return
  }

  try {
    const result = await sendOneshot(body)
    if (myId !== requestId) return
    rememberStat(result)
    const reply = extractAssistant(result)
    assistant.content = reply
    assistant.streaming = false
    save()
    render()
    const truncated = result?.result?.truncated || result?.truncated
    setStatus(truncated ? '已回复（响应可能被网关截断）。' : '已回复。', 'ok')
  } catch (err) {
    if (myId !== requestId) return
    messages.pop()
    messages.pop()
    save()
    render()
    setStatus(err instanceof Error ? err.message : String(err), 'error')
  } finally {
    if (myId === requestId) {
      setBusy(false)
      streamHandle = null
    }
  }
}

installKeyboardAssist()
load()
render()
autoResizeInput()
setStatus('就绪')
if (window.PocketVoiceInput) {
  voiceInput = window.PocketVoiceInput.mount({
    textarea: input,
    onStatus: setStatus,
    onDraft: function () {
      autoResizeInput()
      syncSendEnabled()
    },
  })
}

if (!hasAi()) {
  showApiBanner(
    '请配对网关、同步宿主 LLM，并授权本应用 chat_completions。请勿在应用内硬编码 API Key。',
  )
  setStatus('API 不可用', 'error')
} else if (!hasStream() && hasChat()) {
  setStatus('已就绪（非流式）', 'ok')
} else if (hasStream()) {
  setStatus('已就绪', 'ok')
}

form.addEventListener('submit', (e) => {
  e.preventDefault()
  void send()
})

input.addEventListener('input', () => {
  autoResizeInput()
  syncSendEnabled()
})

input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    void send()
  }
})

input.addEventListener('paste', (e) => {
  const files = e.clipboardData && e.clipboardData.files
  if (!files || !files.length) return
  const hasImage = Array.from(files).some((f) =>
    String(f.type || '').startsWith('image/'),
  )
  if (!hasImage) return
  e.preventDefault()
  void (async () => {
    try {
      const remain = MAX_IMAGES - draftImages.length
      if (remain <= 0) {
        setStatus('最多附带 4 张图片', 'error')
        return
      }
      const picked = await filesToImages(files, remain)
      draftImages = draftImages.concat(picked).slice(0, MAX_IMAGES)
      renderDraftThumbs()
      syncSendEnabled()
      setStatus('已粘贴图片', 'ok')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), 'error')
    }
  })()
})

if (btnAlbum && albumInput) {
  btnAlbum.addEventListener('click', () => {
    void pickViaInput(albumInput, 'album').catch((err) => {
      setStatus(err instanceof Error ? err.message : String(err), 'error')
    })
  })
}

if (btnCamera && cameraInput) {
  btnCamera.addEventListener('click', () => {
    void pickViaInput(cameraInput, 'camera').catch((err) => {
      setStatus(err instanceof Error ? err.message : String(err), 'error')
    })
  })
}

renderDraftThumbs()
syncSendEnabled()

btnCancel.addEventListener('click', () => {
  requestId += 1
  if (streamHandle && typeof streamHandle.cancel === 'function') {
    streamHandle.cancel()
    streamHandle = null
  }
  const last = messages[messages.length - 1]
  if (last && last.role === 'assistant' && last.streaming) {
    last.streaming = false
    if (!String(last.content || '').trim()) {
      messages.pop()
    }
  }
  setBusy(false)
  save()
  render()
  setStatus('已停止', 'error')
})

suggestEl.addEventListener('click', (e) => {
  const t = e.target
  if (!(t instanceof HTMLElement)) return
  const chip = t.closest('.suggest-chip')
  if (!chip) return
  const prompt = chip.getAttribute('data-prompt')
  if (!prompt) return
  input.value = prompt
  autoResizeInput()
  input.focus()
})

btnClearSeed.addEventListener('click', () => {
  if (streaming) return
  localStorage.removeItem(SEEDED_KEY)
  localStorage.removeItem(KEY)
  messages = []
  save()
  render()
  btnClearSeed.hidden = true
  setStatus('已清除示例', 'ok')
})

btnClear.addEventListener('click', () => {
  void (async () => {
    if (streaming) {
      setStatus('请先停止生成', 'error')
      return
    }
    const toArchive = persistableMessages()
    if (!toArchive.length) {
      messages = []
      sessionMeta = { sessionId: '', analyzedThrough: 0 }
      sessionStat = {}
      save()
      saveMeta()
      render()
      setStatus('已开始新对话')
      return
    }
    if (!window.sepzok?.harness?.archiveSession) {
      setStatus(
        '当前环境无 sepzok.harness（请在运行页打开）。未归档，对话未清空。',
        'error',
      )
      return
    }
    btnClear.disabled = true
    setStatus('正在归档…', 'busy')
    try {
      const result = await window.sepzok.harness.archiveSession({
        messages: toArchive,
        sessionId: sessionMeta.sessionId || undefined,
        analyzedThrough: sessionMeta.analyzedThrough,
        usage: sessionStat.usage,
        model: sessionStat.model,
        providerId: sessionStat.providerId,
      })
      messages = []
      sessionMeta = { sessionId: '', analyzedThrough: 0 }
      sessionStat = {}
      save()
      saveMeta()
      render()
      if (result?.error) {
        setStatus('已归档。规则蒸馏未完成：' + result.error)
      } else if (result?.addedOrMerged > 0) {
        setStatus('已归档并开始新对话（提炼 ' + result.addedOrMerged + ' 条规则）。', 'ok')
      } else {
        setStatus('已归档并开始新对话。', 'ok')
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      btnClear.disabled = false
    }
  })()
})
