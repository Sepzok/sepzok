/**
 * Sepzok platform example: ambient mic level via sepzok.speech.record().level
 * Source of truth for Agent tool read_platform_example id=speech-mic-level
 * Noise meter / rough dB / level bar: host capture (native mic on installed app)
 * → poll level() (RMS 0–1). Do not getUserMedia / MediaRecorder in the light-app
 * iframe (some WebViews cannot open the mic even after system grant).
 * Hold-to-talk place fill still uses speech-asr.
 * Default: open the mic from a button; always cancel/stop. Never leave the mic on. No hardcoded keys.
 *
 * set_meta({ requestedCapabilities: [{
 *   connectionId: 'sepzok-speech', capabilities: ['speech_recognize'],
 * }] })
 */
function hasSepzokSpeechRecord() {
  return typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.record === 'function'
}

/** Call from a button after a permanent deny; do not auto-jump. Installed app only. */
function openMicSettings() {
  if (typeof window.openHostAppSettings === 'function') window.openHostAppSettings()
}

/**
 * Start an ambient level meter. Returns { stop }; stop clears the poll and closes the mic.
 * onLevel(rms) gets RMS 0–1; rough dB ≈ 20*log10(rms) + offset.
 */
async function startAmbientMeter(onLevel) {
  if (!hasSepzokSpeechRecord()) {
    throw new Error('Host mic capture is unavailable. Grant sepzok-speech; the installed app uses the native mic. Do not iframe getUserMedia.')
  }
  var rec = await sepzok.speech.record()
  var timer = 0
  var stopped = false
  function tick() {
    if (stopped || !rec || typeof rec.level !== 'function') return
    Promise.resolve(rec.level()).then(function (rms) {
      if (stopped) return
      var n = typeof rms === 'number' && rms > 0 ? rms : 0
      if (typeof onLevel === 'function') onLevel(n)
    }).catch(function () { /* old hosts without level stay silent */ })
  }
  timer = setInterval(tick, 120)
  tick()
  return {
    stop: function () {
      if (stopped) return
      stopped = true
      if (timer) clearInterval(timer)
      timer = 0
      if (rec && typeof rec.cancel === 'function') return Promise.resolve(rec.cancel())
      if (rec && typeof rec.stop === 'function') return Promise.resolve(rec.stop()).then(function () {})
    },
  }
}

/** Rough dB estimate (not a calibrated instrument). rms comes from level(). */
function roughDbFromRms(rms, offset) {
  var x = typeof rms === 'number' && rms > 1e-8 ? rms : 1e-8
  var db = 20 * Math.log(x) / Math.LN10 + (typeof offset === 'number' ? offset : 94)
  if (db < 30) db = 30
  if (db > 110) db = 110
  return db
}

void startAmbientMeter
void roughDbFromRms
void openMicSettings
