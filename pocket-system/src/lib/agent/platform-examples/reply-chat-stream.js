/**
 * Sepzok platform example: sepzok.reply.chatStream
 * Source of truth for Agent tool read_platform_example id=reply-chat-stream
 * Runtime bridge: src/lib/runtime.ts
 *
 * On-device short reply only. Do not call sepzok.ai — that is host dialogue.
 * Never hardcode API keys — use granted sepzok-reply via the host gateway.
 * Pass tier (fast / standard / high). Do not pass a model id — the host picks
 * the installed pack. Missing pack → host download-and-enable. Do not call sepzok.ai.
 */
function hasSlmChatStream() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.reply &&
    typeof sepzok.reply.chatStream === 'function'
  )
}

/**
 * @param {Array<{role:string,content:string}>} messages
 * @param {{ onDelta?: (t:string)=>void, onDone?: (p:{text:string})=>void, onError?: (e:string)=>void }} [handlers]
 * @returns {{ cancel: function }}
 */
function streamSlmAssistant(messages, handlers) {
  var h = handlers || {}
  if (!hasSlmChatStream()) {
    var msg =
      'sepzok.reply.chatStream 由宿主当场补齐；不可用时再试一次，勿硬编码 API Key，勿改走 sepzok.ai。'
    if (h.onError) h.onError(msg)
    return { cancel: function () {} }
  }
  return sepzok.reply.chatStream({
    messages: messages || [],
    tier: 'standard',
    onDelta: h.onDelta,
    onDone: h.onDone,
    onError: h.onError,
  })
}

// Example wiring:
// var handle = streamSlmAssistant(
//   [{ role: 'user', content: '写三句短开场' }],
//   {
//     onDelta: function (t) { outEl.textContent += t },
//     onDone: function (p) { statusEl.textContent = '完成 ' + (p.text || '').length + ' 字' },
//     onError: function (e) { statusEl.textContent = e },
//   },
// )
// document.getElementById('cancel').onclick = function () { handle.cancel() }
