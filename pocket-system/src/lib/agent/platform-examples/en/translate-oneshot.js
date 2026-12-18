/**
 * Sepzok platform example: sepzok.translate (one-shot zh↔en)
 * Source of truth for Agent tool read_platform_example id=translate-oneshot
 * Runtime bridge: src/lib/runtime/translateBridge.ts
 * Injected when requestedCapabilities includes sepzok-translate,
 * or source uses sepzok.translate. No host-space gate.
 *
 * One user path: sepzok.translate({ text, from, to }).
 * Host picks the engine before the call. Do not call sepzok.ai / sepzok.reply to translate.
 * If sepzok.translate is missing, fail honestly. If the host cannot translate,
 * the promise rejects with one line — do not fake a translation.
 * v1 is zh↔en, oneshot, about 400 characters.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-translate',
 *     capabilities: ['translate'],
 *     description: 'Chinese–English translation',
 *   }],
 * })
 */

function hasSepzokTranslate() {
  return (
    typeof sepzok !== 'undefined' &&
    typeof sepzok.translate === 'function'
  )
}

/**
 * @param {string} text
 * @param {'zh'|'en'|'auto'} [from]
 * @param {'zh'|'en'} [to]
 * @returns {Promise<string>}
 */
async function translateOnce(text, from, to) {
  if (!hasSepzokTranslate()) {
    throw new Error('sepzok.translate is not available here')
  }
  var result = await sepzok.translate({
    text: text,
    from: from || 'auto',
    to: to,
  })
  if (!result || typeof result.text !== 'string' || !result.text.trim()) {
    throw new Error('Translation failed. Try again.')
  }
  return result.text
}

void translateOnce
