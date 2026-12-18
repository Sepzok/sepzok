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
 *       description: '本机短答',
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
  return '当前无 sepzok.reply.chat。官方连接由宿主当场补齐；勿硬编码 API Key，勿改走 sepzok.ai。'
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
  throw new Error('本机模型返回为空或格式无法解析')
}

// Example:
// slmChatOnce([{ role: 'user', content: '用一句话介绍你自己' }])
//   .then(function (text) { outEl.textContent = text })
//   .catch(function (err) { statusEl.textContent = err.message || String(err) })
