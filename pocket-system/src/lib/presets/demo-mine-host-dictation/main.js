/**
 * 跨设备听写 — sepzok.speech.record + recognize
 * 本机不够时宿主可走我的其它设备识别；结果写回本页。
 * storage: sepzok-demo-mine-host-dictation-
 */
var PREFIX = 'sepzok-demo-mine-host-dictation-'
var KEYS = { transcript: PREFIX + 'transcript' }

function byId(id) {
  return document.getElementById(id)
}
function toast(msg, kind) {
  var el = byId('toast')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
  el.classList.remove('is-ok', 'is-err', 'is-busy')
  if (kind === 'ok') el.classList.add('is-ok')
  else if (kind === 'error') el.classList.add('is-err')
  else if (kind === 'busy') el.classList.add('is-busy')
}
function showBanner(msg) {
  var el = byId('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}
function hasSpeech() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.speech &&
    typeof sepzok.speech.record === 'function' &&
    typeof sepzok.speech.recognize === 'function'
  )
}

var pill = byId('cap-pill')
var holdBtn = byId('hold-btn')
var strip = byId('listening-strip')
var transcript = byId('transcript')
transcript.value = localStorage.getItem(KEYS.transcript) || ''

if (!hasSpeech()) {
  showBanner('请授权语音识别。连上你的设备后，本机不够也可由其它设备识别。')
  pill.textContent = '未就绪'
  pill.classList.add('is-err')
  holdBtn.disabled = true
} else {
  showBanner('')
  pill.textContent = '已就绪'
  pill.classList.add('is-ok')
}

var recording = null
var active = false

async function startHold() {
  if (active || !hasSpeech()) return
  active = true
  holdBtn.classList.add('is-active')
  holdBtn.textContent = '松开结束'
  strip.hidden = false
  toast('正在听…', 'busy')
  try {
    recording = await sepzok.speech.record()
  } catch (e) {
    active = false
    holdBtn.classList.remove('is-active')
    holdBtn.textContent = '按住说话'
    strip.hidden = true
    toast(e instanceof Error ? e.message : String(e), 'error')
  }
}

async function stopHold() {
  if (!active) return
  active = false
  holdBtn.classList.remove('is-active')
  holdBtn.textContent = '按住说话'
  strip.hidden = true
  var rec = recording
  recording = null
  if (!rec || typeof rec.stop !== 'function') return
  toast('识别中…', 'busy')
  try {
    var wav = await rec.stop()
    var audioBase64 = wav && (wav.audioBase64 || wav.base64)
    if (!audioBase64) throw new Error('没有采到声音')
    var out = await sepzok.speech.recognize({
      audioBase64: audioBase64,
      format: (wav && wav.format) || 'wav',
      sampleRate: (wav && wav.sampleRate) || 16000,
    })
    var text = (out && (out.text || (out.data && out.data.text))) || ''
    if (typeof text !== 'string') text = ''
    text = text.trim()
    if (!text) {
      toast('没有识别到文字', 'error')
      return
    }
    var deviceName =
      (out && typeof out.deviceName === 'string' && out.deviceName) ||
      (out && out.data && typeof out.data.deviceName === 'string' && out.data.deviceName) ||
      ''
    var prev = transcript.value.trim()
    transcript.value = prev ? prev + '\n' + text : text
    localStorage.setItem(KEYS.transcript, transcript.value)
    var deviceEl = byId('device-label')
    if (deviceEl) {
      deviceEl.hidden = !deviceName
      deviceEl.textContent = deviceName ? '识别来自「' + deviceName + '」' : ''
      deviceEl.setAttribute('data-testid', 'mesh-dictation-device')
    }
    toast(deviceName ? '已写入结果（' + deviceName + '）' : '已写入结果', 'ok')
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error')
  }
}

holdBtn.addEventListener('pointerdown', function (ev) {
  ev.preventDefault()
  void startHold()
})
holdBtn.addEventListener('pointerup', function (ev) {
  ev.preventDefault()
  void stopHold()
})
holdBtn.addEventListener('pointercancel', function () {
  void stopHold()
})
transcript.addEventListener('input', function () {
  localStorage.setItem(KEYS.transcript, transcript.value)
})
