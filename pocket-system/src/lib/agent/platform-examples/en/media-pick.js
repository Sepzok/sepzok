/**
 * Sepzok platform example: sepzok.media.pick (camera / album)
 * Source of truth for Agent tool read_platform_example id=media-pick
 * Runtime bridge: src/lib/runtime/mediaBridge.ts
 * Injected on the installed Android/iOS app when requestedCapabilities includes
 * sepzok-media (or source uses sepzok.media) and host device.media is active.
 * Web / Studio preview injects the same host bridge; the host uses a same-gesture
 * file input. Do not invent a picker in the iframe.
 *
 * Call from a user gesture (button click). Host opens the system camera or album.
 * Prefer an action sheet: Take photo / Choose from album — do not drop a raw file input in chat.
 * Album does not request media_images (Photo Picker / onShowFileChooser).
 * Do not use getUserMedia inside the sandbox iframe on the installed app.
 * Live frames for a game use sepzok.camera (camera-preview). Host find-face / objects use sepzok.detect.
 * OEM WebViews often fail iframe camera/album; sepzok.media.pick / scanQr go through the host.
 * Cancelled pick returns { images: [] }. Camera permission / HEIC / huge files throw.
 * purpose: 'display' (default, chat/preview; typical 4MB photos OK) · 'send' · 'llm' (4MB).
 * Live QR: sepzok.media.scanQr() — host preview decodes while aiming (jsQR if no
 * BarcodeDetector). No live preview → host opens camera/album and decodes.
 * Cancelled → { cancelled: true }.
 *
 * Paste / drag-and-drop: wire DOM in the light app, FileReader → data URL, then
 * sepzok.media.ingest({ dataUrls, purpose }). Same size / purpose limits as pick.
 * getCapabilities().ingest / paste / drop are true when the host bridge is present.
 * Do not put a raw <input type=file> in chat for the camera/album path.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-media',
 *     capabilities: ['media_pick'],
 *     description: 'Camera, album pick, or live QR scan',
 *   }],
 * })
 */

function hasSepzokMedia() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.media &&
    typeof sepzok.media.pick === 'function'
  )
}

function requireSepzokMedia() {
  if (!hasSepzokMedia()) {
    throw new Error('sepzok.media is not available here (needs the Sepzok host + album/camera plugin)')
  }
}

/** @param {'camera'|'album'} source */
async function pickOneImage(source) {
  requireSepzokMedia()
  var result = await sepzok.media.pick({
    source: source === 'camera' ? 'camera' : 'album',
    maxCount: 1,
    purpose: 'display',
  })
  var images = (result && result.images) || []
  return images[0] || null
}

async function showPicked(imgEl, source) {
  var picked = await pickOneImage(source)
  if (!picked || !picked.dataUrl) return null
  imgEl.src = picked.dataUrl
  return picked
}

async function scanQrLive() {
  requireSepzokMedia()
  if (typeof sepzok.media.scanQr !== 'function') {
    throw new Error('sepzok.media.scanQr is not available here; take a photo and decode locally')
  }
  var result = await sepzok.media.scanQr()
  if (!result || result.cancelled) return null
  return result.rawValue || null
}

function readFileAsDataUrl(file) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not read image'))
    }
    reader.onerror = function () {
      reject(new Error('Could not read image'))
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Paste / drop File → host ingest (purpose llm by default).
 * @param {File|FileList|File[]} files
 * @param {'display'|'send'|'llm'} [purpose]
 */
async function ingestFromFiles(files, purpose) {
  requireSepzokMedia()
  if (typeof sepzok.media.ingest !== 'function') {
    throw new Error('sepzok.media.ingest is not available; update Sepzok to paste or drop images')
  }
  var list = Array.isArray(files)
    ? files
    : files && typeof files.length === 'number'
      ? Array.prototype.slice.call(files)
      : files
        ? [files]
        : []
  var imageFiles = list.filter(function (f) {
    return f && typeof f.type === 'string' && f.type.indexOf('image/') === 0
  })
  if (!imageFiles.length) return []
  var dataUrls = []
  for (var i = 0; i < imageFiles.length && i < 9; i++) {
    dataUrls.push(await readFileAsDataUrl(imageFiles[i]))
  }
  var result = await sepzok.media.ingest({
    dataUrls: dataUrls,
    maxCount: dataUrls.length,
    purpose: purpose || 'llm',
  })
  return (result && result.images) || []
}

void showPicked
void scanQrLive
void ingestFromFiles
