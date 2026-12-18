/**
 * Sepzok platform example: sepzok.ime (system keyboard)
 * Source of truth for Agent tool read_platform_example id=speech-ime
 * Runtime bridge: src/lib/runtime/imeBridge.ts
 * Injected when source uses sepzok.ime and host plugin speech-ime is on.
 *
 * Studio Agent (not app JS):
 *   set_meta({ acceptKeyboard: true })
 * Clear: set_meta({ acceptKeyboard: null })
 * Settings → Keyboard lists the app. Picking it snapshots the document.
 * claim() from a gesture still works. Does not switch current by itself.
 * Keyboard surface: showPicker cycles Sepzok keyboards (dictation / QWERTY / claimed).
 * Long-press the native switch key to leave to another system IME.
 * Then commit / deleteBackward / setComposing / sendKey into the focused field.
 * Chinese words: host plugin ime-pinyin (space ime.pinyin); read_platform_example id=ime-pinyin.
 * Multi-finger keys: read_platform_example id=ime-pad-keys (host fires one click per finger on down).
 * Slot height: read_platform_example id=ime-pad-fit (strip, not a full page; never 100vh).
 * Key chrome (space/enter/delete/switch as keys, not page buttons): ime-pad-chrome.
 * Key pad: read_agent_workflow id=ime-keyboard-skeleton. Do not copy Sepzok Dictation hold/.btn.
 * Draw a keyboard UI for status().surface === 'keyboard' (setHeight for room).
 * Speech is one way to produce text (official app speech-ime). Only the installed app can be the phone keyboard.
 * On the web you only type inside Sepzok — it cannot be the phone keyboard.Desktop / preview: status().available === false.
 * Frozen: password/PIN fields never commit / compose / read surrounding
 * (field().secret). sendKey only BACK to leave. Do not probe SepzokAndroid.
 */
function hasSepzokIme() {
  return typeof sepzok !== 'undefined' && sepzok.ime && typeof sepzok.ime.status === 'function'
}

function requireSepzokIme() {
  if (!hasSepzokIme()) {
    throw new Error('sepzok.ime is not available here')
  }
}

/** Call from a user gesture (enable button). */
async function claimAsKeyboard() {
  requireSepzokIme()
  var snap = await sepzok.ime.status()
  if (!snap.available) {
    throw new Error('Open this in the installed app')
  }
  await sepzok.ime.claim()
  await sepzok.ime.setHeight({ px: 280 })
  snap = await sepzok.ime.status()
  if (!snap.enabled) {
    await sepzok.ime.openSettings()
  } else if (!snap.current) {
    await sepzok.ime.showPicker()
  }
  return sepzok.ime.status()
}

async function typeIntoField(text) {
  requireSepzokIme()
  var field = await sepzok.ime.field()
  if (field.secret) {
    throw new Error('Password fields are not available to light apps')
  }
  await sepzok.ime.commit({ text: String(text || '') })
}

/** Compose + surrounding for an in-WebView candidate bar. */
async function composeAndRead(text) {
  requireSepzokIme()
  var field = await sepzok.ime.field()
  if (field.secret) {
    throw new Error('Password fields are not available to light apps')
  }
  await sepzok.ime.setComposing({ text: String(text || ''), cursor: 1 })
  var around = await sepzok.ime.surrounding({ before: 64, after: 64 })
  return around
}

async function confirmCompose() {
  requireSepzokIme()
  await sepzok.ime.finishComposing()
}

async function pressKey(code) {
  requireSepzokIme()
  var field = await sepzok.ime.field()
  if (field.secret && String(code).toUpperCase() !== 'BACK') {
    throw new Error('Password fields are not available to light apps')
  }
  await sepzok.ime.sendKey({ code: code, action: 'press' })
}

/** Speech is one implementation — not required for a custom keyboard. */
async function dictateOnce() {
  requireSepzokIme()
  var field = await sepzok.ime.field()
  if (field.secret) {
    throw new Error('Password fields are not available to light apps')
  }
  if (!sepzok.speech || typeof sepzok.speech.record !== 'function') {
    throw new Error('sepzok.speech.record is not available here')
  }
  var rec = await sepzok.speech.record()
  var wav = await rec.stop()
  var result = await sepzok.speech.recognize({
    audioBase64: wav.audioBase64,
    format: wav.format || 'wav',
    sampleRate: wav.sampleRate || 16000,
  })
  var text = result && result.text ? String(result.text).trim() : ''
  if (!text) throw new Error("Didn't catch that. Try again.")
  await sepzok.ime.commit({ text: text })
  return text
}

void claimAsKeyboard
void typeIntoField
void composeAndRead
void confirmCompose
void pressKey
void dictateOnce
