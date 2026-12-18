/**
 * Mine host ASR mesh — same sepzok.speech API.
 * Default is this device. A ready mine device can be chosen with 换一台.
 * The person on the capture device finishes the recording. Do not invent peer origins.
 * Result stays in the app (transcript).
 */
;(async () => {
  const speech = window.sepzok && window.sepzok.speech
  if (!speech || typeof speech.record !== 'function' || typeof speech.recognize !== 'function') {
    document.body.textContent = '需要宿主语音识别'
    return
  }
  try {
    // Product path: hold-to-talk → record → recognize. Mesh is invisible.
    const rec = await speech.record()
    // Demo: stop immediately with empty/short clip if auto; real UI uses pointer hold.
    const wav = await rec.stop()
    const audioBase64 = wav && (wav.audioBase64 || wav.base64)
    if (!audioBase64) {
      document.body.textContent = '还没有采到声音'
      return
    }
    const out = await speech.recognize({
      audioBase64: audioBase64,
      format: (wav && wav.format) || 'wav',
      sampleRate: (wav && wav.sampleRate) || 16000,
    })
    const text = (out && out.text) || ''
    document.body.textContent = text.trim() || '没有识别到文字'
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    // Host shows a device-name list when several mine peers are ready.
    document.body.textContent = msg
  }
})()
