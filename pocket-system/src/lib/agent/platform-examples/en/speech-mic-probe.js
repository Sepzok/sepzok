/**
 * Sepzok platform example: multi-grade mic data via sepzok.speech.record().probe / subscribe
 * Source of truth for Agent tool read_platform_example id=speech-mic-probe
 * Host supplies level / envelope bars / time-domain window; compute spectrum and pitch
 * from samples in the light app. L4: subscribe pushes fixed PCM chunks — always stop/unsubscribe.
 * Do not iframe getUserMedia. Open the mic from a button. No hardcoded keys.
 *
 * set_meta({ requestedCapabilities: [{
 *   connectionId: 'sepzok-speech', capabilities: ['speech_recognize'],
 * }] })
 */
function hasSepzokSpeechRecord() {
  return typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.record === 'function'
}

function openMicSettings() {
  if (typeof window.openHostAppSettings === 'function') window.openHostAppSettings()
}

/** Poll probe: detail = rms | bars | samples. */
async function startProbeMeter(detail, onData) {
  if (!hasSepzokSpeechRecord()) {
    throw new Error('Host mic capture is unavailable. Grant sepzok-speech; the installed app uses the native mic. Do not iframe getUserMedia.')
  }
  var rec = await sepzok.speech.record()
  var timer = 0
  var stopped = false
  function tick() {
    if (stopped || !rec || typeof rec.probe !== 'function') return
    Promise.resolve(rec.probe({ detail: detail || 'rms', length: 1024, barCount: 32 })).then(function (row) {
      if (stopped) return
      if (typeof onData === 'function') onData(row)
    }).catch(function () { /* older host without probe */ })
  }
  timer = setInterval(tick, detail === 'samples' ? 80 : 120)
  tick()
  return {
    stop: function () {
      if (stopped) return
      stopped = true
      if (timer) clearInterval(timer)
      timer = 0
      if (rec && typeof rec.cancel === 'function') return Promise.resolve(rec.cancel())
    },
  }
}

/**
 * Rough spectrum bars: simple DFT magnitude on a samples window (not a production FFT).
 * bins are 0–1; demo only.
 */
function roughSpectrumBars(samples, barCount) {
  var n = samples && samples.length ? samples.length : 0
  var bars = []
  var count = barCount > 0 ? barCount : 32
  for (var b = 0; b < count; b++) bars.push(0)
  if (n < 8) return bars
  for (var k = 0; k < count; k++) {
    var re = 0
    var im = 0
    var freq = (k + 1) / (2 * count)
    for (var i = 0; i < n; i++) {
      var ang = 2 * Math.PI * freq * i
      var s = samples[i] || 0
      re += s * Math.cos(ang)
      im += s * Math.sin(ang)
    }
    var mag = Math.sqrt(re * re + im * im) / n
    bars[k] = mag > 1 ? 1 : mag
  }
  return bars
}

/** L4: subscribe to push chunks; stitch a few for RMS. Always stop. */
async function startPcmStream(onRms) {
  if (!hasSepzokSpeechRecord()) {
    throw new Error('Host mic capture is unavailable. Grant sepzok-speech. Do not iframe getUserMedia.')
  }
  var rec = await sepzok.speech.record()
  if (typeof rec.subscribe !== 'function') {
    throw new Error('This host does not support the record stream; use probe({ detail: "samples" }) instead')
  }
  var sub = await rec.subscribe({
    hopMs: 40,
    format: 'pcm_s16le_b64',
    onChunk: function (chunk) {
      if (typeof chunk.dropped === 'number' && chunk.dropped > 0) {
        /* Consumer was slow; host dropped older chunks */
      }
      var rms = 0
      if (chunk.pcmBase64 && typeof atob === 'function') {
        var bin = atob(chunk.pcmBase64)
        var sum = 0
        var samples = Math.floor(bin.length / 2)
        for (var i = 0; i < samples; i++) {
          var lo = bin.charCodeAt(i * 2)
          var hi = bin.charCodeAt(i * 2 + 1)
          var s = (hi << 8) | lo
          if (s >= 0x8000) s -= 0x10000
          var x = s / 32768
          sum += x * x
        }
        rms = samples ? Math.sqrt(sum / samples) : 0
      }
      if (typeof onRms === 'function') onRms(rms, chunk)
    },
  })
  return {
    stop: function () {
      if (sub && typeof sub.stop === 'function') return Promise.resolve(sub.stop())
      if (rec && typeof rec.unsubscribe === 'function') return Promise.resolve(rec.unsubscribe())
      if (rec && typeof rec.cancel === 'function') return Promise.resolve(rec.cancel())
    },
  }
}

void startProbeMeter
void roughSpectrumBars
void startPcmStream
void openMicSettings
