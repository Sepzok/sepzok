/**
 * 角色实时聊 — ASR + SLM + TTS；自绘舞台气泡。可选 sepzok.home.info。
 * storage: sepzok-live-chat-
 * 不声明宿主吉祥物能力，不调吉祥物桥。勿 iframe getUserMedia。
 */
var PREFIX = 'sepzok-live-chat-'
var KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft' }
var TAG = 'live-chat'

function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch (e) { toast('本地保存失败', 'error'); return false }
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
function hasSlm() {
  return typeof sepzok !== 'undefined' && sepzok.reply && typeof sepzok.reply.chat === 'function'
}
function hasAsr() {
  return typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.recognize === 'function' &&
    typeof sepzok.speech.record === 'function'
}
function hasTts() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.speak === 'function'
}
function hasHomeInfo() {
  return typeof sepzok !== 'undefined' && sepzok.home && sepzok.home.info &&
    typeof sepzok.home.info.say === 'function'
}

function setMood(mood) {
  var el = byId('char')
  if (el) el.setAttribute('data-mood', mood || 'idle')
}

var bubbleTimer = null
function showStageBubble(text) {
  var el = byId('char-bubble')
  if (!el) return
  var line = (text || '').trim().slice(0, 140)
  if (!line) {
    el.hidden = true
    el.textContent = ''
    setMood('idle')
    return
  }
  el.hidden = false
  el.textContent = line
  setMood('talk')
  if (bubbleTimer) clearTimeout(bubbleTimer)
  bubbleTimer = setTimeout(function () {
    el.hidden = true
    setMood('idle')
  }, 8000)
}

function refreshPill() {
  var pill = byId('conn-pill')
  var missing = []
  if (!hasSlm()) missing.push('本机短答')
  if (!hasAsr()) missing.push('听写')
  if (!hasTts()) missing.push('朗读')
  pill.classList.remove('is-ok', 'is-err')
  if (missing.length) {
    pill.textContent = '缺 ' + missing.join('·')
    pill.classList.add('is-err')
    showBanner('需要安装版并授权：' + missing.join('、') + '。本机模型在设置里下载；听写/朗读走 sepzok.speech。')
  } else {
    pill.textContent = '已就绪'
    pill.classList.add('is-ok')
    showBanner('')
  }
}

function renderMessages(list) {
  var box = byId('messages')
  var empty = byId('empty')
  box.textContent = ''
  if (!list.length) { empty.hidden = false; return }
  empty.hidden = true
  list.forEach(function (m) {
    var el = document.createElement('div')
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant')
    el.textContent = m.content
    box.appendChild(el)
  })
  box.scrollTop = box.scrollHeight
}

function extractReply(result) {
  var data = (result && result.result && result.result.data) || (result && result.data) || result
  var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
  if (typeof text === 'string' && text.trim()) return text.trim()
  if (typeof data === 'string' && data.trim()) return data.trim()
  if (data && typeof data.text === 'string') return data.text.trim()
  return ''
}

async function speakReply(text) {
  if (!byId('opt-tts').checked || !hasTts() || !text) return
  try { await sepzok.speech.speak({ text: text }) } catch (e) { /* 朗读失败不挡对话 */ }
}

async function syncHomeInfo(text) {
  if (!byId('opt-home-info').checked || !hasHomeInfo() || !text) return
  try {
    await sepzok.home.info.say({
      text: text.slice(0, 140),
      autoDismissMs: 8000,
      tag: TAG,
    })
  } catch (e) { /* 信息栏可选 */ }
}

async function sendTurn(prompt) {
  var text = (prompt || '').trim()
  if (!text) { toast('请先说一句或输入', 'error'); return }
  if (!hasSlm()) { toast('无 sepzok.reply.chat', 'error'); return }
  messages.push({ role: 'user', content: text })
  saveJSON(KEYS.messages, messages)
  byId('prompt').value = ''
  saveJSON(KEYS.draft, '')
  renderMessages(messages)
  setMood('listen')
  var pending = document.createElement('div')
  pending.className = 'bubble assistant is-pending'
  pending.textContent = '正在回答…'
  byId('messages').appendChild(pending)
  byId('empty').hidden = true
  byId('btn-send').disabled = true
  toast('请求中…', 'busy')
  try {
    var result = await sepzok.reply.chat({
      messages: messages.map(function (m) { return { role: m.role, content: m.content } }),
    })
    var reply = extractReply(result)
    pending.remove()
    if (!reply) throw new Error('模型没有返回正文')
    messages.push({ role: 'assistant', content: reply })
    saveJSON(KEYS.messages, messages)
    renderMessages(messages)
    toast('已回答', 'ok')
    showStageBubble(reply)
    await speakReply(reply)
    await syncHomeInfo(reply)
  } catch (err) {
    pending.remove()
    setMood('idle')
    toast(err && err.message ? err.message : '回答失败', 'error')
  } finally {
    byId('btn-send').disabled = false
  }
}

function bindHoldToTalk(btn) {
  var handle = null
  var stopWanted = false
  function setListening(on) {
    btn.classList.toggle('is-listening', on)
    btn.textContent = on ? '松开结束' : '按住说话'
    setMood(on ? 'listen' : 'idle')
  }
  function start(ev) {
    ev.preventDefault()
    if (!hasAsr()) { toast('无听写桥', 'error'); return }
    if (btn.setPointerCapture && ev.pointerId != null) {
      try { btn.setPointerCapture(ev.pointerId) } catch (e) {}
    }
    stopWanted = false
    handle = null
    setListening(true)
    var startLive = typeof sepzok.speech.listen === 'function'
      ? function () {
          return sepzok.speech.listen({
            onPartial: function (partial) {
              if (partial && partial.text) byId('prompt').value = partial.text
            },
          })
        }
      : function () { return sepzok.speech.record() }
    Promise.resolve(startLive()).then(function (h) {
      handle = h
      if (stopWanted) return end()
    }).catch(function (err) {
      handle = null
      setListening(false)
      toast(err && err.message ? err.message : '开麦失败', 'error')
    })
  }
  function end() {
    stopWanted = true
    setListening(false)
    var h = handle
    handle = null
    if (!h || typeof h.stop !== 'function') return
    Promise.resolve(h.stop()).then(function (res) {
      var text = ''
      if (res && typeof res.text === 'string') text = res.text
      else if (res && res.result && typeof res.result.text === 'string') text = res.result.text
      if (text) return text
      if (res && res.audioBase64 && typeof sepzok.speech.recognize === 'function') {
        return sepzok.speech.recognize({
          audioBase64: res.audioBase64,
          format: res.format || 'wav',
          sampleRate: res.sampleRate || 16000,
        }).then(function (rec) {
          if (rec && typeof rec.text === 'string') return rec.text
          if (rec && rec.result && typeof rec.result.text === 'string') return rec.result.text
          return ''
        })
      }
      return byId('prompt').value.trim() || ''
    }).then(function (text) {
      if (text) {
        byId('prompt').value = text
        saveJSON(KEYS.draft, text)
        void sendTurn(text)
      } else {
        toast('没有听清，请再说一次', 'error')
      }
    }).catch(function (err) {
      toast(err && err.message ? err.message : '识别失败', 'error')
    })
  }
  btn.addEventListener('pointerdown', start)
  btn.addEventListener('pointerup', end)
  btn.addEventListener('pointercancel', end)
  btn.addEventListener('lostpointercapture', end)
}

var messages = loadJSON(KEYS.messages, [])
if (!Array.isArray(messages)) messages = []
renderMessages(messages)
byId('prompt').value = loadJSON(KEYS.draft, '') || ''
byId('prompt').addEventListener('input', function () {
  saveJSON(KEYS.draft, byId('prompt').value)
})
byId('btn-send').onclick = function () { void sendTurn(byId('prompt').value) }
byId('btn-clear').onclick = function () {
  messages = []
  saveJSON(KEYS.messages, messages)
  renderMessages(messages)
  showStageBubble('')
  toast('已清空', 'ok')
  if (hasHomeInfo()) {
    try { void sepzok.home.info.clear({ tag: TAG }) } catch (e) { /* optional */ }
  }
}
bindHoldToTalk(byId('btn-hold'))
refreshPill()
