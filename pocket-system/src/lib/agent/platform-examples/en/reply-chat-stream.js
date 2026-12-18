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
      'sepzok.reply.chatStream is healed in place by the host; try again if it is still unavailable. Do not hardcode API keys or call sepzok.ai.'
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
//   [{ role: 'user', content: 'Write three short openings' }],
//   {
//     onDelta: function (t) { outEl.textContent += t },
//     onDone: function (p) { statusEl.textContent = 'done ' + (p.text || '').length + ' chars' },
//     onError: function (e) { statusEl.textContent = e },
//   },
// )
// document.getElementById('cancel').onclick = function () { handle.cancel() }
