/**
 * Sepzok platform example: sepzok.ai.chat (one-shot)
 * Source of truth for Agent tool read_platform_example id=ai-chat-oneshot
 * Runtime bridge: src/lib/runtime.ts (RunView; needs gateway + chat_completions grant)
 *
 * Prefer sepzok.ai.chat for short replies; use chatStream for long generation.
 * Installed Android runs oneshot invoke off the UI thread; still prefer chatStream so tokens appear sooner.
 * Never hardcode API keys — requestCapabilities sepzok-llm / chat_completions.
 * On-device short replys use sepzok.reply (see reply-chat-oneshot). Do not mix the two.
 * Demo apps may switch official LLM models: sepzok.ai.getProviders() / selectProvider(id).
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-llm',
 *       capabilities: ['chat_completions'],
 *       description: '宿主 OpenAI 兼容 chat',
 *     }],
 *   })
 */
function hasSepzokAiChat() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.ai &&
    typeof sepzok.ai.chat === 'function'
  )
}

function capabilityHint() {
  return '当前无 sepzok.ai.chat（请配对网关、同步宿主 LLM，并授权 chat_completions）。勿硬编码 API Key。'
}

/**
 * @param {Array<{role:string,content:string}>} messages
 * @returns {Promise<string>}
 */
async function chatOnce(messages) {
  if (!hasSepzokAiChat()) {
    throw new Error(capabilityHint())
  }
  var result = await sepzok.ai.chat({ messages: messages || [] })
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
  throw new Error('模型返回为空或格式无法解析')
}

// Example:
// chatOnce([{ role: 'user', content: '用一句话介绍 Sepzok' }])
//   .then(function (text) { outEl.textContent = text })
//   .catch(function (err) { statusEl.textContent = err.message || String(err) })
