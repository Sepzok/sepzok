/**
 * Mine host ASR mesh — same sepzok.speech API.
 * Default is this device. A ready mine device can be chosen from the device list.
 * The person on the capture device finishes the recording. Do not invent peer origins.
 * Result stays in the app (transcript).
 */
;(async () => {
  const speech = window.sepzok && window.sepzok.speech
  if (!speech || typeof speech.record !== 'function' || typeof speech.recognize !== 'function') {
    document.body.textContent = 'Host speech recognition is required'
    return
  }
  try {
    const rec = await speech.record()
    const wav = await rec.stop()
    const audioBase64 = wav && (wav.audioBase64 || wav.base64)
    if (!audioBase64) {
      document.body.textContent = 'No audio captured yet'
      return
    }
    const out = await speech.recognize({
      audioBase64: audioBase64,
      format: (wav && wav.format) || 'wav',
      sampleRate: (wav && wav.sampleRate) || 16000,
    })
    const text = (out && out.text) || ''
    document.body.textContent = text.trim() || 'No speech recognized'
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    document.body.textContent = msg
  }
})()
