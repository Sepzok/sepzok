/**
 * Sepzok platform example: sepzok.reply.chat (one-shot)
 * Source of truth for Agent tool read_platform_example id=reply-chat-oneshot
 * Runtime bridge: src/lib/runtime.ts (RunView; needs gateway + sepzok-reply grant)
 *
 * On-device short reply only. Do not call sepzok.ai — that is host dialogue.
 * Never hardcode API keys — requestCapabilities sepzok-reply / chat_completions.
 * Studio Agent uses sepzok-llm and will not write apps with this slot.
 * Pass tier (fast / standard / high). Do not pass a model id — the host picks
 * the installed pack. Missing pack → host download-and-enable. Do not call sepzok.ai.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-reply',
 *       capabilities: ['chat_completions'],
 *       description: 'On-device short reply short answer',
 *     }],
 *   })
 */
function hasSepzokSlmChat() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.reply &&
    typeof sepzok.reply.chat === 'function'
  )
}

function capabilityHint() {
  return 'sepzok.reply.chat is not available here. The host heals official connections in place. Do not hardcode API keys or call sepzok.ai.'
}

/**
 * @param {Array<{role:string,content:string}>} messages
 * @returns {Promise<string>}
 */
async function slmChatOnce(messages) {
  if (!hasSepzokSlmChat()) {
    throw new Error(capabilityHint())
  }
  var result = await sepzok.reply.chat({
    messages: messages || [],
    tier: 'standard',
  })
  var data =
    (result && result.result && result.result.data) ||
    (result && result.data) ||
    result
  var content =
    data &&
    data.choices &&
    data.choices[0] &&
    data.choices[0].message &&
    data.choices[0].message.content
  if (typeof content === 'string' && content.trim()) return content.trim()
  if (typeof data === 'string' && data.trim()) return data.trim()
  throw new Error('On-device model returned empty or an unreadable shape')
}

// Example:
// slmChatOnce([{ role: 'user', content: 'Introduce yourself in one sentence' }])
//   .then(function (text) { outEl.textContent = text })
//   .catch(function (err) { statusEl.textContent = err.message || String(err) })
