/**
 * Sepzok platform example: sepzok.speech.speak
 * Source of truth for Agent tool read_platform_example id=speech-tts
 * Runtime: injects sepzok.speech when gateway paired (RunView + Studio).
 * Unpaired / unauthorized → no bridge; do not hardcode OpenSpeech keys.
 *
 * 宿主可能是云端或本机朗读（安装版、浏览器已下载本机模型，或投屏客人页打开设备内语音）。
 * 演示可切换供应商：getProviders('tts') / selectProvider('tts', id)。
 * 音色：getSpeakers() / selectSpeaker(id)；speak 不传 speaker 则用当前所选。
 * 情感：getEmotions()；有列表才传 emotion，空列表不要传。
 * 语气说明：云端可传 style（整段语气，如「用说书的语气」）；本机小雅不要传。
 * 速度：speak({ speed }) 可省略，默认 1。
 * 长文本由宿主分段合成，speak 仍一次返回整段音频；勿自己切句循环调用以免叠音。
 * 已知按钮短语启动时 sepzok.speech.prepare([{ text }])，点击仍只 speak；宿主缓存，勿写入 assets/。
 * 客户输入同样 speak，勿在应用内自建音频缓存。固定口播 + 长尾文本见 speech-tts-cache。
 * 云端：登录 session 同步 gateway connection `sepzok-speech`。
 * 禁止在应用内硬编码 Key。
 * 宿主只按声明授权，代码调用了 sepzok.speech 却没声明，收尾会被拦。
 * 打开应用就要朗读：如下声明。只在用户打开朗读开关后才朗读：同一行加 optional: true，
 * 首次朗读时才询问授权，打开应用不弹。
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-speech',
 *     capabilities: ['speech_synthesis'],
 *     description: '语音播放',
 *     // optional: true,  // 开关默认关时加上
 *   }],
 * })
 */
function hasSepzokSpeechSpeak() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.speak === 'function'
}

/**
 * @param {string} text
 * @param {{ speaker?: string, emotion?: string, style?: string, speed?: number }} [opts]
 * @returns {Promise<{ dataUrl: string, speaker?: string, mimeType?: string }>}
 */
async function speakText(text, opts) {
  var t = String(text || '').trim()
  if (!t) throw new Error('需要合成文本 text')
  if (!hasSepzokSpeechSpeak()) {
    throw new Error(
      '当前无语音合成桥（未配对网关或未注入）。请配对本机互联并授权 sepzok-speech；安装版或浏览器已下载本机模型后可离线朗读。勿硬编码 Key。',
    )
  }
  var payload = { text: t }
  if (opts && opts.speaker) payload.speaker = opts.speaker
  if (opts && opts.emotion) payload.emotion = opts.emotion
  if (opts && opts.style) payload.style = opts.style
  if (opts && typeof opts.speed === 'number') payload.speed = opts.speed
  return sepzok.speech.speak(payload)
}

async function listAndSelectSpeaker(speakerId) {
  if (!sepzok.speech.getSpeakers || !sepzok.speech.selectSpeaker) {
    throw new Error('当前宿主不支持切换音色，请更新应用。')
  }
  var view = await sepzok.speech.getSpeakers()
  if (speakerId) return sepzok.speech.selectSpeaker(speakerId)
  return view
}

async function listAndSelectEmotion(emotionId) {
  if (!sepzok.speech.getEmotions || !sepzok.speech.selectEmotion) {
    throw new Error('当前宿主不支持切换情感，请更新应用。')
  }
  var view = await sepzok.speech.getEmotions()
  var options = (view && view.options) || []
  if (!options.length) return view
  if (emotionId) return sepzok.speech.selectEmotion(emotionId)
  return view
}

async function playSpoken(text, audioEl) {
  var emotions = typeof sepzok.speech.getEmotions === 'function' ? await sepzok.speech.getEmotions() : { options: [] }
  var emotion = emotions && emotions.options && emotions.options.length ? emotions.selectedId : ''
  var r = await speakText(text, {
    emotion: emotion || undefined,
    style: '用说书的语气，情绪跟着情节走',
    speed: 1,
  })
  if (audioEl) audioEl.src = r.dataUrl
  return r
}

/** Known phrases (buttons). Host pins them; do not write audio into assets/. */
async function prepareSpokenLines(lines) {
  if (!hasSepzokSpeechSpeak()) {
    throw new Error(
      '当前无语音合成桥（未配对网关或未注入）。请配对本机互联并授权 sepzok-speech。勿硬编码 Key。',
    )
  }
  var items = []
  for (var i = 0; i < (lines || []).length; i++) {
    var t = String(lines[i] || '').trim()
    if (t) items.push({ text: t })
  }
  if (!items.length) return { ready: 0 }
  if (typeof sepzok.speech.prepare === 'function') return sepzok.speech.prepare(items)
  for (var j = 0; j < items.length; j++) await sepzok.speech.speak(items[j])
  return { ready: items.length }
}

void playSpoken
void prepareSpokenLines
void listAndSelectSpeaker
void listAndSelectEmotion
