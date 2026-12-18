/**
 * Sepzok platform example: sepzok.detect.detect
 * Source of truth for Agent tool read_platform_example id=detect-still
 * Runtime bridge: src/lib/runtime/detectBridge.ts
 *
 * On-device find-face and objects. Boxes only. One API, two ways to get a photo
 * (do not split face / object into two example ids):
 * - album: host photo picker
 * - camera: system camera shutter, then detect
 * kinds defaults to installed packs; an explicit missing pack errors honestly.
 * No silent skip, no cloud. Cancelled → empty boxes + cancelled, not a failure.
 *
 * Forbidden: iframe getUserMedia / sending pixels / dataUrl / detectFrame / DIY face detection.
 * Missing pack → Settings → Speech and models.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-detect',
 *       capabilities: ['detect'],
 *       description: 'Find faces and objects',
 *     }],
 *   })
 */
function hasSepzokDetect() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.detect &&
    typeof sepzok.detect.detect === 'function'
  )
}

function requireDetect() {
  if (!hasSepzokDetect()) {
    throw new Error('sepzok.detect is not available. Download a find-face or object pack in Settings → Speech and models.')
  }
}

function parseDetectResult(result) {
  var data = (result && result.result) || result
  return {
    boxes: data && Array.isArray(data.boxes) ? data.boxes : [],
    cancelled: Boolean(data && data.cancelled),
  }
}

async function detectFromAlbum(kinds) {
  requireDetect()
  return parseDetectResult(await sepzok.detect.detect({ source: 'album', kinds: kinds }))
}

async function detectFromCamera(kinds) {
  requireDetect()
  return parseDetectResult(await sepzok.detect.detect({ source: 'camera', kinds: kinds }))
}

/** kind from an action sheet: only 'camera' | 'album' */
async function chooseThenDetect(kind, kinds) {
  if (kind === 'camera') return detectFromCamera(kinds)
  if (kind === 'album') return detectFromAlbum(kinds)
  throw new Error('Pick a photo from the album or camera.')
}

void detectFromAlbum
void detectFromCamera
void chooseThenDetect
