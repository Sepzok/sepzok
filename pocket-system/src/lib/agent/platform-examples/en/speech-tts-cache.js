/**
 * Sepzok platform example: host-cached TTS (buttons + customer text)
 * Source of truth for Agent tool read_platform_example id=speech-tts-cache
 *
 * Fixed button lines and customer input share sepzok.speech.speak. The host caches by text + voice + params.
 * prepare known phrases at startup; clicks only speak. First customer synthesis is live; the same line + voice plays instantly later.
 * Do not bake TTS audio or write it into assets/; do not build an iframe storage audio cache.
 * UI click sounds use sfx-core, not this example.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-speech',
 *     capabilities: ['speech_synthesis'],
 *     description: 'Speech playback',
 *   }],
 * })
 */
function hasSepzokSpeechSpeak() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.speak === 'function'
}

function requireSpeak() {
  if (!hasSepzokSpeechSpeak()) {
    throw new Error(
      'Speech synthesis bridge is not available. Pair Device Link and grant sepzok-speech; the installed app or a browser with an on-device model can speak offline. Do not hardcode keys.',
    )
  }
}

/** Known button lines — pin so LRU does not evict them. */
async function prepareButtonLines(lines) {
  requireSpeak()
  var items = []
  for (var i = 0; i < lines.length; i++) {
    var t = String(lines[i] || '').trim()
    if (t) items.push({ text: t })
  }
  if (!items.length) return { ready: 0 }
  if (typeof sepzok.speech.prepare === 'function') {
    return sepzok.speech.prepare(items)
  }
  for (var j = 0; j < items.length; j++) {
    await sepzok.speech.speak(items[j])
  }
  return { ready: items.length }
}

async function playSpoken(text, audioEl) {
  requireSpeak()
  var t = String(text || '').trim()
  if (!t) throw new Error('Need synthesis text')
  var r = await sepzok.speech.speak({ text: t })
  if (audioEl) audioEl.src = r.dataUrl
  return r
}

void prepareButtonLines
void playSpoken
