/**
 * Sepzok platform example: host-cached TTS (buttons + customer text)
 * Source of truth for Agent tool read_platform_example id=speech-tts-cache
 *
 * 固定按钮口播和客户输入共用 sepzok.speech.speak。宿主按文本+音色+参数缓存。
 * 已知短语启动时 prepare，点击只 speak。客户输入第一次合成，之后同句同音色秒播。
 * 勿把 TTS 音频烘焙或写入 assets/；勿在 iframe 存储里自建音频缓存。
 * UI 点击音走 sfx-core，不是本例。
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-speech',
 *     capabilities: ['speech_synthesis'],
 *     description: '语音播放',
 *   }],
 * })
 */
function hasSepzokSpeechSpeak() {
  return typeof sepzok !== 'undefined' && sepzok.speech && typeof sepzok.speech.speak === 'function'
}

function requireSpeak() {
  if (!hasSepzokSpeechSpeak()) {
    throw new Error(
      '当前无语音合成桥。请配对本机互联并授权 sepzok-speech；安装版或浏览器已下载本机模型后可离线朗读。勿硬编码 Key。',
    )
  }
}

/** Known button lines — pin so LRU does not evict them. */
async function prepareButtonLines(lines) {
  requireSpeak()
  var items = []
  for (var i = 0; i < lines.length; i++) {
    var t = String(lines[i] || '').trim()
    if (t) items.push({ text: t })
  }
  if (!items.length) return { ready: 0 }
  if (typeof sepzok.speech.prepare === 'function') {
    return sepzok.speech.prepare(items)
  }
  for (var j = 0; j < items.length; j++) {
    await sepzok.speech.speak(items[j])
  }
  return { ready: items.length }
}

async function playSpoken(text, audioEl) {
  requireSpeak()
  var t = String(text || '').trim()
  if (!t) throw new Error('需要合成文本 text')
  var r = await sepzok.speech.speak({ text: t })
  if (audioEl) audioEl.src = r.dataUrl
  return r
}

void prepareButtonLines
void playSpoken
