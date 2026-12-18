/**
 * Sepzok platform example: sepzok.ai.chatStream with images
 * Source of truth for Agent tool read_platform_example id=ai-chat-with-image
 * Runtime bridge: src/lib/runtime.ts
 * Injected when gateway paired + chat_completions granted (RunView and Studio preview).
 *
 * Sources: album (<input accept=image/*>) · camera (capture=environment) · paste.
 * Camera: requestHostPermission('camera') via sepzok-host-perm. Album: do not
 * request media_images — Photo Picker / onShowFileChooser does not need it;
 * a prompt/denied result would block the picker.
 * Do not send camera/album through the speech-record bridge.
 * unsupported → continue; WebView onShowFileChooser still opens album/camera.
 * Vision goes through sepzok.ai / sepzok-llm. On-device short reply is sepzok.reply — do not mix.
 * DeepSeek / non-vision models: host captions via visual_understanding or omits
 * images; never send image_url to the text model (no silent random official fallback).
 * Never hardcode API keys — use granted sepzok-llm via the host gateway.
 */
var MAX_IMAGES = 4
/** Delay before treating window focus (no change) as cancel — Android races change. */
var PICK_INPUT_FOCUS_CANCEL_MS = 1500

function hasChatStream() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.ai &&
    typeof sepzok.ai.chatStream === 'function'
  )
}

/** Camera only. Album skips media_images — Photo Picker does not need it. */
async function ensureCameraPermission() {
  if (typeof window.requestHostPermission === 'function') {
    var st = await window.requestHostPermission('camera')
    if (st === 'denied' || st === 'prompt') {
      throw new Error('Camera permission is required')
    }
  }
}

/**
 * @param {HTMLInputElement} inputEl
 * @param {'album'|'camera'} mode
 * @returns {Promise<File[]>}
 */
async function pickImageFilesLite(inputEl, mode) {
  if (mode === 'camera') await ensureCameraPermission()
  inputEl.value = ''
  if (mode === 'camera') {
    inputEl.setAttribute('accept', 'image/*')
    inputEl.setAttribute('capture', 'environment')
    inputEl.removeAttribute('multiple')
  } else {
    inputEl.setAttribute('accept', 'image/*')
    inputEl.removeAttribute('capture')
    inputEl.setAttribute('multiple', '')
  }
  return new Promise(function (resolve, reject) {
    var settled = false
    function finish(files) {
      if (settled) return
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      resolve(files)
    }
    function onChange() {
      finish(inputEl.files ? Array.from(inputEl.files) : [])
    }
    function onFocus() {
      window.setTimeout(function () {
        if (!settled) finish([])
      }, PICK_INPUT_FOCUS_CANCEL_MS)
    }
    inputEl.addEventListener('change', onChange, { once: true })
    window.addEventListener('focus', onFocus, { once: true })
    try {
      inputEl.click()
    } catch (err) {
      settled = true
      inputEl.removeEventListener('change', onChange)
      window.removeEventListener('focus', onFocus)
      reject(err instanceof Error ? err : new Error('Could not open the image picker'))
    }
  })
}

function fileToDataUrl(file) {
  if (!file || file.size === 0) {
    return Promise.reject(new Error('Image file is empty. Try again.'))
  }
  return new Promise(function (resolve, reject) {
    var reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Failed to read the image'))
    }
    reader.onerror = function () {
      reject(new Error('Failed to read the image'))
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Build OpenAI multimodal user message. Non-vision models get a caption or omit note; they do not silent-fallback to a random official model.
 * @param {string} text
 * @param {string[]} dataUrls
 */
function buildUserMessageWithImages(text, dataUrls) {
  var urls = (dataUrls || []).slice(0, MAX_IMAGES)
  if (!urls.length) return { role: 'user', content: text || '' }
  var parts = []
  if (text && String(text).trim()) {
    parts.push({ type: 'text', text: String(text).trim() })
  }
  urls.forEach(function (url) {
    parts.push({ type: 'image_url', image_url: { url: url } })
  })
  return { role: 'user', content: parts }
}

/**
 * @param {Array<{role:string,content:string|Array}>} messages
 * @param {{ onDelta?: function, onDone?: function, onError?: function }} [handlers]
 */
function streamWithImages(messages, handlers) {
  var h = handlers || {}
  if (!hasChatStream()) {
    var msg =
      'sepzok.ai.chatStream needs host AI configured; if unavailable, tell the user. Do not hardcode API keys.'
    if (h.onError) h.onError(msg)
    return { cancel: function () {} }
  }
  return sepzok.ai.chatStream({
    messages: messages || [],
    onDelta: h.onDelta,
    onDone: h.onDone,
    onError: h.onError,
  })
}

// Example wiring:
// var album = document.getElementById('album')
// var camera = document.getElementById('camera')
// document.getElementById('pick-album').onclick = async function () {
//   var files = await pickImageFilesLite(album, 'album')
//   var url = await fileToDataUrl(files[0])
//   streamWithImages([buildUserMessageWithImages('What is this?', [url])], {
//     onDelta: function (t) { outEl.textContent += t },
//     onError: function (e) { statusEl.textContent = e },
//   })
// }
