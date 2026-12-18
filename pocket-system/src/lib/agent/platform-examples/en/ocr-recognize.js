/**
 * Sepzok platform example: sepzok.ocr.recognize
 * Source of truth for Agent tool read_platform_example id=ocr-recognize
 * Runtime bridge: src/lib/runtime/ocrBridge.ts
 *
 * On-device text recognition. One API, two ways to get a photo (do not split ids):
 * - album: host photo picker, then recognize
 * - camera: system camera live preview; user taps the shutter, then recognize
 *   (this is "aim the camera and tap a button")
 * Product shape: two buttons, or an action sheet Take photo / Choose from album.
 * Cancelled or no text → empty string, not a failure.
 *
 * Forbidden: iframe getUserMedia / frame-by-frame OCR / invented live APIs /
 * sending pixels into recognize / sepzok.ai or cloud OCR.
 * Live frames use sepzok.camera. Host find-face / objects use sepzok.detect;
 * do not invent face detection in the iframe.
 * Missing pack → honest error, no silent cloud fallback. No hardcoded keys.
 * Ask the user to open Settings → Speech and models and download the pack
 * (the engine installs with the model).
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-ocr',
 *       capabilities: ['recognize'],
 *       description: 'On-device text recognition',
 *     }],
 *   })
 */
function hasSepzokOcrRecognize() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.ocr &&
    typeof sepzok.ocr.recognize === 'function'
  )
}

function requireOcr() {
  if (!hasSepzokOcrRecognize()) {
    throw new Error('sepzok.ocr.recognize is unavailable. In the installed app, open Settings → Speech and models and download the pack (the engine installs with the model).')
  }
}

function parseOcrResult(result) {
  var data = (result && result.result) || result
  return {
    text: data && typeof data.text === 'string' ? data.text : '',
    blocks: data && Array.isArray(data.blocks) ? data.blocks : [],
  }
}

async function recognizeFromAlbum() {
  requireOcr()
  return parseOcrResult(await sepzok.ocr.recognize({ source: 'album' }))
}

async function recognizeFromCamera() {
  requireOcr()
  return parseOcrResult(await sepzok.ocr.recognize({ source: 'camera' }))
}

/** kind comes from an action sheet or two buttons: only 'camera' | 'album' */
async function chooseThenRecognize(kind) {
  if (kind === 'camera') return recognizeFromCamera()
  if (kind === 'album') return recognizeFromAlbum()
  throw new Error('Pick a photo from the album or camera.')
}

void recognizeFromAlbum
void recognizeFromCamera
void chooseThenRecognize
