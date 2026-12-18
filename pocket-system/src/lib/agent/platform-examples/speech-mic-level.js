/**
 * Sepzok platform example: ambient mic level via sepzok.speech.record().level
 * Source of truth for Agent tool read_platform_example id=speech-mic-level
 * 噪音计 / 分贝估值 / 电平条：宿主采集（安装版原生麦）→ 轮询 level()（RMS 0–1）。
 * 勿在轻应用 iframe 里 getUserMedia / MediaRecorder（部分机型 WebView 无法打开麦克风，
 * 会报「未获得麦克风权限」即使系统已授权）。听写填地点仍用 speech-asr。
 * 默认点按钮才开麦；停止时必须 cancel/stop。非常开麦。禁硬编码 Key。
 *
 * set_meta({ requestedCapabilities: [{
 *   connectionId: 'sepzok-speech', capabilities: ['speech_recognize'],
 * }] })
 */
function hasSepzokSpeechRecord() {
  return typeof sepzok !== 'undefined' && sepzok.speech &&
    typeof sepzok.speech.record === 'function'
}

/** 永久拒绝后由按钮调用，勿自动跳转。安装版才有。 */
function openMicSettings() {
  if (typeof window.openHostAppSettings === 'function') window.openHostAppSettings()
}

/**
 * 开始测环境音量。返回 { stop }；stop 后停止轮询并关麦。
 * onLevel(rms) 里 rms 为 0–1，可换成粗略分贝：20*log10(rms) + offset。
 */
async function startAmbientMeter(onLevel) {
  if (!hasSepzokSpeechRecord()) {
    throw new Error('当前无宿主麦采集。请授权 sepzok-speech；安装版走原生麦。勿 iframe getUserMedia。')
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
    }).catch(function () { /* 旧宿主无 level 当静音 */ })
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

/** 粗略分贝估值（非专业仪器）。rms 来自 level()。 */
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
