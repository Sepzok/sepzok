/**
 * Sepzok platform example: multi-grade mic data via sepzok.speech.record().probe / subscribe
 * Source of truth for Agent tool read_platform_example id=speech-mic-probe
 * 电平 / 波形条 / 时域窗由宿主提供；频谱与音高在轻应用里用 samples 自算。
 * L4：subscribe 推送定长 PCM 块；用完必须 stop/unsubscribe。勿 iframe getUserMedia。
 * 默认点按钮才开麦。禁硬编码 Key。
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

/** 轮询 probe：detail = rms | bars | samples。 */
async function startProbeMeter(detail, onData) {
  if (!hasSepzokSpeechRecord()) {
    throw new Error('当前无宿主麦采集。请授权 sepzok-speech；安装版走原生麦。勿 iframe getUserMedia。')
  }
  var rec = await sepzok.speech.record()
  var timer = 0
  var stopped = false
  function tick() {
    if (stopped || !rec || typeof rec.probe !== 'function') return
    Promise.resolve(rec.probe({ detail: detail || 'rms', length: 1024, barCount: 32 })).then(function (row) {
      if (stopped) return
      if (typeof onData === 'function') onData(row)
    }).catch(function () { /* 旧宿主无 probe */ })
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
 * 粗频谱条示意：对 samples 窗做简易 DFT 幅度（非专业 FFT 库）。
 * bins 为 0–1；仅演示，正式产品可换成熟算法。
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

/** L4：订阅推送块；拼几块算 RMS。务必 stop。 */
async function startPcmStream(onRms) {
  if (!hasSepzokSpeechRecord()) {
    throw new Error('当前无宿主麦采集。请授权 sepzok-speech。勿 iframe getUserMedia。')
  }
  var rec = await sepzok.speech.record()
  if (typeof rec.subscribe !== 'function') {
    throw new Error('当前宿主不支持录音流订阅，请改用 probe({ detail: "samples" })')
  }
  var sub = await rec.subscribe({
    hopMs: 40,
    format: 'pcm_s16le_b64',
    onChunk: function (chunk) {
      if (typeof chunk.dropped === 'number' && chunk.dropped > 0) {
        /* 消费者偏慢：宿主已丢旧块 */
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
