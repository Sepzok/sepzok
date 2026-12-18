/**
 * Sepzok platform example: sepzok.ai.chatStream
 * Source of truth for Agent tool read_platform_example id=ai-chat-stream
 * Runtime bridge: src/lib/runtime.ts
 * Injected when gateway paired + chat_completions granted (RunView and Studio preview).
 *
 * Prefer chatStream for long generation; keep sepzok.ai.chat for short one-shot.
 * Never hardcode API keys — use granted sepzok-llm via the host gateway.
 * On-device short replys use sepzok.reply.chatStream (see reply-chat-stream). Do not mix the two.
 * Demo apps may switch official LLM models: sepzok.ai.getProviders() / selectProvider(id).
 */
function hasChatStream() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.ai &&
    typeof sepzok.ai.chatStream === 'function'
  )
}

/**
 * @param {Array<{role:string,content:string}>} messages
 * @param {{ onDelta?: (t:string)=>void, onDone?: (p:{text:string})=>void, onError?: (e:string)=>void }} [handlers]
 * @returns {{ cancel: function }}
 */
function streamAssistant(messages, handlers) {
  var h = handlers || {}
  if (!hasChatStream()) {
    var msg =
      'sepzok.ai.chatStream needs host AI configured; if unavailable, tell the user. Do not hardcode API keys.'
    if (h.onError) h.onError(msg)
    return { cancel: function () {} }
  }
  return sepzok.ai.chatStream({
    messages: messages || [],
    onDelta: h.onDelta,
    onDone: h.onDone,
    onError: h.onError,
  })
}

// Example wiring:
// var handle = streamAssistant(
//   [{ role: 'user', content: 'Write an opening' }],
//   {
//     onDelta: function (t) { outEl.textContent += t },
//     onDone: function (p) { statusEl.textContent = 'done ' + (p.text || '').length + ' chars' },
//     onError: function (e) { statusEl.textContent = e },
//   },
// )
// document.getElementById('cancel').onclick = function () { handle.cancel() }
