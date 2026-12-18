/**
 * Sepzok platform example: sepzok.speech.record / listen (preferred)
 * Source of truth for Agent tool read_platform_example id=speech-asr
 * Hold to talk → host capture (installed app uses the native mic) → live captions.
 * Prefer sepzok.speech.listen({ onPartial, onFinal }); if listen is missing, record → snapshot → recognize.
 * Do not getUserMedia inside the light-app iframe (some WebViews cannot open the mic).
 * Do not iframe getUserMedia / MediaRecorder; speech-asr-webaudio is retired — do not copy it.
 * Default: mic on while held, stop on release. Do not lock the mic on a short tap. Auto record/listen on enter only if the author explicitly asks.
 * Never leave the mic always on. Never hardcode OpenSpeech keys.
 * The host may be cloud speech or an on-device model (installed app, browser with a downloaded model, or the cast guest page with device speech on); the light app still only calls sepzok.speech.*.
 * Demo apps may switch providers in-app: sepzok.speech.getProviders('asr'|'tts') / selectProvider(kind, id) / onProvidersChange(fn).
 * Installed-app recognize / listen runs in the host background; the light app still calls once — do not poll stacked recognize.
 *
 * set_meta({ requestedCapabilities: [{
 *   connectionId: 'sepzok-speech', capabilities: ['speech_recognize'],
 * }] })
 */
function hasSepzokSpeechAsr() {
  return typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.recognize === 'function' &&
    typeof sepzok.speech.record === 'function'
}

/** Call from a button after a permanent deny; do not auto-jump. Installed app only. */
function openMicSettings() {
  if (typeof window.openHostAppSettings === 'function') window.openHostAppSettings()
}

/** Hold to talk: start on pointerdown, end on pointerup. Release must stop — do not turn a tap into keep-listening.
 * listen() returns { stop } immediately; do not treat the return as a Promise and call .stop on that (the mic stays on).
 * Status copy lives on the hold-to-talk button (idle "Hold to talk", after mic-on "Release to finish" or live captions); do not add a separate "Listening" line. */
function startHoldToTalkLive(onPartial) {
  if (!hasSepzokSpeechAsr()) {
    throw new Error('Speech capture/recognize bridge is not available. Pair the gateway and grant sepzok-speech; the installed app or a browser with an on-device model can dictate offline. Do not hardcode keys.')
  }
  if (typeof sepzok.speech.listen === 'function') {
    return sepzok.speech.listen({ onPartial: onPartial })
  }
  return sepzok.speech.record()
}

/** Copy this whole bind: press starts, release / lost capture must stop. A tap must also stop. */
function bindHoldToTalk(btn, onPartial, onFinal) {
  var handle = null
  var stopWanted = false
  function start(ev) {
    ev.preventDefault()
    if (btn.setPointerCapture && ev.pointerId != null) {
      try { btn.setPointerCapture(ev.pointerId) } catch (e) { /* some WebViews lack capture */ }
    }
    stopWanted = false
    handle = null
    Promise.resolve(startHoldToTalkLive(onPartial)).then(function (h) {
      handle = h
      if (stopWanted) return end()
    }).catch(function () {
      handle = null
      stopWanted = false
    })
  }
  function end() {
    stopWanted = true
    var h = handle
    handle = null
    if (!h || typeof h.stop !== 'function') return
    return Promise.resolve(h.stop()).then(function (res) {
      if (onFinal) onFinal(res)
    })
  }
  btn.addEventListener('pointerdown', start)
  btn.addEventListener('pointerup', end)
  btn.addEventListener('pointercancel', end)
  btn.addEventListener('lostpointercapture', end)
}

async function recognizeUtterance(wav) {
  if (!hasSepzokSpeechAsr()) {
    throw new Error('Speech recognize bridge is not available. Pair the gateway and grant sepzok-speech; if offline speech is not downloaded, tell the user to open Settings. Do not hardcode keys.')
  }
  return sepzok.speech.recognize({
    audioBase64: wav.audioBase64,
    format: wav.format || 'wav',
    sampleRate: wav.sampleRate || 16000,
  })
}

void startHoldToTalkLive; void bindHoldToTalk; void recognizeUtterance; void openMicSettings
