/**
 * Sepzok platform example: sepzok.speech.speak
 * Source of truth for Agent tool read_platform_example id=speech-tts
 * Runtime: injects sepzok.speech when gateway paired (RunView + Studio).
 * Unpaired / unauthorized → no bridge; do not hardcode OpenSpeech keys.
 *
 * The host may be cloud TTS or on-device speech (installed app, browser with a downloaded on-device model, or the cast guest page with device speech on).
 * Demos may switch providers: getProviders('tts') / selectProvider('tts', id).
 * Voice: getSpeakers() / selectSpeaker(id); omit speaker on speak to use the current selection.
 * Emotion: getEmotions(); pass emotion only when the list is non-empty.
 * Style note: cloud may take style (whole-passage tone, e.g. "in a storyteller's voice"); do not pass it for the on-device Xiaoya voice.
 * Speed: speak({ speed }) may be omitted; default 1.
 * The host splits long text; speak still returns one full audio clip — do not loop speak yourself (overlap).
 * Pin known button phrases at startup with sepzok.speech.prepare([{ text }]); clicks still only speak. The host caches — do not write assets/.
 * Customer input also uses speak; do not build an in-app audio cache. Fixed lines + long-tail text: speech-tts-cache.
 * Cloud: the signed-in session syncs gateway connection `sepzok-speech`.
 * Never hardcode keys in the app.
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

/**
 * @param {string} text
 * @param {{ speaker?: string, emotion?: string, style?: string, speed?: number }} [opts]
 * @returns {Promise<{ dataUrl: string, speaker?: string, mimeType?: string }>}
 */
async function speakText(text, opts) {
  var t = String(text || '').trim()
  if (!t) throw new Error('Need synthesis text')
  if (!hasSepzokSpeechSpeak()) {
    throw new Error(
      'Speech synthesis bridge is not available (gateway unpaired or not injected). Pair Device Link and grant sepzok-speech; the installed app or a browser with an on-device model can speak offline. Do not hardcode keys.',
    )
  }
  var payload = { text: t }
  if (opts && opts.speaker) payload.speaker = opts.speaker
  if (opts && opts.emotion) payload.emotion = opts.emotion
  if (opts && opts.style) payload.style = opts.style
  if (opts && typeof opts.speed === 'number') payload.speed = opts.speed
  return sepzok.speech.speak(payload)
}

async function listAndSelectSpeaker(speakerId) {
  if (!sepzok.speech.getSpeakers || !sepzok.speech.selectSpeaker) {
    throw new Error('This host cannot switch voices. Please update the app.')
  }
  var view = await sepzok.speech.getSpeakers()
  if (speakerId) return sepzok.speech.selectSpeaker(speakerId)
  return view
}

async function listAndSelectEmotion(emotionId) {
  if (!sepzok.speech.getEmotions || !sepzok.speech.selectEmotion) {
    throw new Error('This host cannot switch emotions. Please update the app.')
  }
  var view = await sepzok.speech.getEmotions()
  var options = (view && view.options) || []
  if (!options.length) return view
  if (emotionId) return sepzok.speech.selectEmotion(emotionId)
  return view
}

async function playSpoken(text, audioEl) {
  var emotions = typeof sepzok.speech.getEmotions === 'function' ? await sepzok.speech.getEmotions() : { options: [] }
  var emotion = emotions && emotions.options && emotions.options.length ? emotions.selectedId : ''
  var r = await speakText(text, {
    emotion: emotion || undefined,
    style: "In a storyteller's voice, follow the plot",
    speed: 1,
  })
  if (audioEl) audioEl.src = r.dataUrl
  return r
}

/** Known phrases (buttons). Host pins them; do not write audio into assets/. */
async function prepareSpokenLines(lines) {
  if (!hasSepzokSpeechSpeak()) {
    throw new Error(
      'Speech synthesis bridge is not available (gateway unpaired or not injected). Pair Device Link and grant sepzok-speech. Do not hardcode keys.',
    )
  }
  var items = []
  for (var i = 0; i < (lines || []).length; i++) {
    var t = String(lines[i] || '').trim()
    if (t) items.push({ text: t })
  }
  if (!items.length) return { ready: 0 }
  if (typeof sepzok.speech.prepare === 'function') return sepzok.speech.prepare(items)
  for (var j = 0; j < items.length; j++) await sepzok.speech.speak(items[j])
  return { ready: items.length }
}

void playSpoken
void prepareSpokenLines
void listAndSelectSpeaker
void listAndSelectEmotion
