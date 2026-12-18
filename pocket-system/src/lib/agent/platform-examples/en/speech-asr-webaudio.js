/**
 * Sepzok platform example: WebView self-capture — retired
 * Source of truth for Agent tool read_platform_example id=speech-asr-webaudio
 *
 * Light apps must not call getUserMedia / MediaRecorder inside the iframe.
 * For dictation or level meters, read_platform_example speech-asr or speech-mic-level (sepzok.speech.*).
 * This id is a migration tip only — do not copy the old WebView self-capture code.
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

/**
 * Retired: the old path called getUserMedia. Use speech-asr bindHoldToTalk / listen instead.
 */
function startHoldToTalkWav() {
  throw new Error(
    'WebView self-capture is retired. read_platform_example speech-asr and use sepzok.speech.record / listen.',
  )
}

async function recognizeUtterance(wav) {
  if (!hasSepzokSpeechAsr()) {
    throw new Error('Speech recognize bridge is not available. Pair the gateway and grant sepzok-speech. Do not hardcode keys.')
  }
  return sepzok.speech.recognize({
    audioBase64: wav.audioBase64,
    format: wav.format || 'wav',
    sampleRate: wav.sampleRate || 16000,
  })
}

void startHoldToTalkWav
void recognizeUtterance
void openMicSettings
void hasSepzokSpeechAsr
