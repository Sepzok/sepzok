/**
 * 问我的设备 — sepzok.reply.chat（本机不够时宿主可走我的其它设备）
 * storage: sepzok-demo-mine-host-chat-
 */
const PREFIX = 'sepzok-demo-mine-host-chat-'
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft' }

function byId(id) {
  return document.getElementById(id)
}
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) {
    return fallback
  }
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
function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.reply && typeof sepzok.reply.chat === 'function'
}
function renderMessages(list) {
  var box = byId('messages')
  var empty = byId('empty')
  box.textContent = ''
  if (!list.length) {
    empty.hidden = false
    return
  }
  empty.hidden = true
  list.forEach(function (m) {
    var el = document.createElement('div')
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant')
    var body = document.createElement('div')
    body.className = 'bubble-body'
    body.textContent = m.content
    el.appendChild(body)
    if (m.role === 'assistant') {
      el.setAttribute('data-testid', 'mesh-chat-answer')
      if (m.deviceName) {
        var meta = document.createElement('div')
        meta.className = 'bubble-meta'
        meta.setAttribute('data-testid', 'mesh-chat-device')
        meta.textContent = '来自「' + m.deviceName + '」'
        el.appendChild(meta)
      }
    }
    box.appendChild(el)
  })
  box.scrollTop = box.scrollHeight
}

var messages = loadJSON(KEYS.messages, [])
if (!Array.isArray(messages)) messages = []
renderMessages(messages)
byId('prompt').value = loadJSON(KEYS.draft, '') || ''

var pill = byId('conn-pill')
if (!hasChat()) {
  showBanner('请授权本机短答对话。连上你的设备后，本机不够也可由其它设备作答。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
} else {
  showBanner('')
  pill.textContent = '已就绪'
  pill.classList.add('is-ok')
}

byId('prompt').addEventListener('input', function () {
  saveJSON(KEYS.draft, byId('prompt').value)
})
byId('btn-clear').onclick = function () {
  messages = []
  saveJSON(KEYS.messages, messages)
  renderMessages(messages)
  toast('已清空', 'ok')
}
byId('btn-send').onclick = async function () {
  var prompt = byId('prompt').value.trim()
  if (!prompt) {
    toast('请先输入问题', 'error')
    return
  }
  if (!hasChat()) {
    toast('对话能力未就绪', 'error')
    return
  }
  messages.push({ role: 'user', content: prompt })
  saveJSON(KEYS.messages, messages)
  byId('prompt').value = ''
  saveJSON(KEYS.draft, '')
  renderMessages(messages)
  var pending = document.createElement('div')
  pending.className = 'bubble assistant is-pending'
  pending.textContent = '正在回答…'
  byId('messages').appendChild(pending)
  byId('empty').hidden = true
  byId('btn-send').disabled = true
  toast('请求中…', 'busy')
  try {
    var result = await sepzok.reply.chat({ messages: [{ role: 'user', content: prompt }] })
    var data = (result && result.result && result.result.data) || (result && result.data) || result
    var text =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content
    if (typeof text !== 'string' || !text.trim()) {
      text = typeof data?.text === 'string' ? data.text : ''
    }
    var deviceName =
      (data && typeof data.deviceName === 'string' && data.deviceName) ||
      (result && typeof result.deviceName === 'string' && result.deviceName) ||
      ''
    pending.remove()
    if (typeof text === 'string' && text.trim()) {
      messages.push({
        role: 'assistant',
        content: text.trim(),
        deviceName: deviceName || undefined,
      })
      saveJSON(KEYS.messages, messages)
      renderMessages(messages)
      toast(deviceName ? '已收到答复（' + deviceName + '）' : '已收到答复', 'ok')
    } else {
      messages.push({ role: 'assistant', content: '没有收到可用回答。可再试一次，或连上你的设备。' })
      saveJSON(KEYS.messages, messages)
      renderMessages(messages)
      toast('返回为空', 'error')
    }
  } catch (e) {
    pending.remove()
    var err = e instanceof Error ? e.message : String(e)
    messages.push({ role: 'assistant', content: '出错：' + err })
    saveJSON(KEYS.messages, messages)
    renderMessages(messages)
    toast(err, 'error')
  } finally {
    byId('btn-send').disabled = false
  }
}
