/**
 * Sepzok platform example: sepzok.speech.record / listen（推荐）
 * Source of truth for Agent tool read_platform_example id=speech-asr
 * 按住说话 → 宿主采集（安装版走原生麦）→ 边说边出字。
 * 优先 sepzok.speech.listen({ onPartial, onFinal })；无 listen 时 record → snapshot → recognize。
 * 勿在轻应用 iframe 里 getUserMedia（部分机型 WebView 无法打开麦克风）。
 * 勿 iframe getUserMedia / MediaRecorder；speech-asr-webaudio 已停用，勿照抄。
 * 默认按住才开麦、松手停止。勿短点锁麦。只有作者明确要求时才进入时自动 record/listen。
 * 非常开麦。禁硬编码 OpenSpeech Key。
 * 宿主可能是云端或本机模型（安装版、浏览器已下载本机模型，或投屏客人页打开设备内语音）；轻应用仍只调 sepzok.speech.*。
 * 演示应用可在应用内切换供应商：sepzok.speech.getProviders('asr'|'tts') / selectProvider(kind, id) / onProvidersChange(fn)。
 * 安装版 recognize / listen 由宿主后台识别，轻应用仍一次调用；勿自己轮询叠多次 recognize。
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

/** 永久拒绝后由按钮调用，勿自动跳转。安装版才有。 */
function openMicSettings() {
  if (typeof window.openHostAppSettings === 'function') window.openHostAppSettings()
}

/** 按住说话：pointerdown 开始，pointerup 结束。松手必须停，勿做成点一下继续听。
 * listen() 立刻有 { stop }；不要把返回值当成 Promise 再 .stop（会一直开麦）。
 * 状态文案写在按住说话按钮上（闲置「按住说话」，开麦后「松开结束」或边说边出字）；不要单独一条「正在聆听」。 */
function startHoldToTalkLive(onPartial) {
  if (!hasSepzokSpeechAsr()) {
    throw new Error('当前无语音采集/识别桥。请配对网关并授权 sepzok-speech；安装版或浏览器已下载本机模型后可离线听写。勿硬编码 Key。')
  }
  if (typeof sepzok.speech.listen === 'function') {
    return sepzok.speech.listen({ onPartial: onPartial })
  }
  return sepzok.speech.record()
}

/** 复制这一整段：按下开麦，松开 / 丢指针立刻 stop。短点也必须停。 */
function bindHoldToTalk(btn, onPartial, onFinal) {
  var handle = null
  var stopWanted = false
  function start(ev) {
    ev.preventDefault()
    if (btn.setPointerCapture && ev.pointerId != null) {
      try { btn.setPointerCapture(ev.pointerId) } catch (e) { /* 部分 WebView 无捕获 */ }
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
    throw new Error('当前无语音识别桥。请配对网关并授权 sepzok-speech；未下载离线语音时向用户说明去设置。勿硬编码 Key。')
  }
  return sepzok.speech.recognize({
    audioBase64: wav.audioBase64,
    format: wav.format || 'wav',
    sampleRate: wav.sampleRate || 16000,
  })
}

void startHoldToTalkLive; void bindHoldToTalk; void recognizeUtterance; void openMicSettings
