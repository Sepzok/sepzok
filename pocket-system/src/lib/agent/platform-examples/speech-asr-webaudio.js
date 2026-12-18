/**
 * Sepzok platform example: WebView self-capture — retired
 * Source of truth for Agent tool read_platform_example id=speech-asr-webaudio
 *
 * 轻应用禁止在 iframe 里 getUserMedia / MediaRecorder。
 * 听写与电平请 read_platform_example speech-asr 或 speech-mic-level（sepzok.speech.*）。
 * 本 id 仅作迁移提示；不要照抄旧 WebView 自采代码。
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

/**
 * 已停用：旧路径会调用 getUserMedia。请改用 speech-asr 的 bindHoldToTalk / listen。
 */
function startHoldToTalkWav() {
  throw new Error(
    'WebView 自采已停用。请 read_platform_example speech-asr，用 sepzok.speech.record / listen。',
  )
}

async function recognizeUtterance(wav) {
  if (!hasSepzokSpeechAsr()) {
    throw new Error('当前无语音识别桥。请配对网关并授权 sepzok-speech。勿硬编码 Key。')
  }
  return sepzok.speech.recognize({
    audioBase64: wav.audioBase64,
    format: wav.format || 'wav',
    sampleRate: wav.sampleRate || 16000,
  })
}

void startHoldToTalkWav
void recognizeUtterance
void openMicSettings
void hasSepzokSpeechAsr
