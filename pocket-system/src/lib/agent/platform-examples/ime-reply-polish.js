/**
 * Sepzok platform example: optional sepzok.reply polish on a system keyboard
 * Source of truth for Agent tool read_platform_example id=ime-reply-polish
 * Runtime: claimed IME document has sepzok.ime + sepzok.capability / sepzok.reply
 * when the app requested sepzok-reply. Keyboard surface uses oneshot chat,
 * not chatStream.
 *
 * If sepzok.reply is missing, skip — do not invent a cloud fallback.
 * Password/PIN: never polish. Studio: set_meta requestedCapabilities
 * sepzok-reply / chat_completions only when the keyboard wants this.
 */
function hasSepzokSlmChat() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.reply &&
    typeof sepzok.reply.chat === 'function'
  )
}

async function polishSelectionOrSkip() {
  if (!sepzok || !sepzok.ime) {
    throw new Error('当前环境无 sepzok.ime')
  }
  var field = await sepzok.ime.field()
  if (field.secret) {
    throw new Error('密码框不开放给轻应用')
  }
  if (!hasSepzokSlmChat()) {
    return { skipped: true }
  }
  var around = await sepzok.ime.surrounding({ before: 120, after: 0 })
  var selected = around && around.selected ? String(around.selected) : ''
  var before = around && around.before ? String(around.before) : ''
  var source = (selected || before).trim()
  if (!source) {
    return { skipped: true, reason: 'empty' }
  }
  var result = await sepzok.reply.chat({
    tier: 'fast',
    messages: [
      { role: 'system', content: '润色用户刚写的字，只返回改好的正文。' },
      { role: 'user', content: source },
    ],
  })
  var data =
    (result && result.result && result.result.data) ||
    (result && result.data) ||
    result
  var text =
    data &&
    data.choices &&
    data.choices[0] &&
    data.choices[0].message &&
    data.choices[0].message.content
  var polished = typeof text === 'string' ? text.trim() : ''
  if (!polished) throw new Error('本机模型没有返回文字')
  if (!selected) {
    await sepzok.ime.deleteBackward({ count: before.length })
  }
  await sepzok.ime.commit({ text: polished })
  return { skipped: false, text: polished }
}

void polishSelectionOrSkip
