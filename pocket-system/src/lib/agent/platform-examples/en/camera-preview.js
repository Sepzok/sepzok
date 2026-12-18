/**
 * Sepzok platform example: sepzok.camera live frames
 * Source of truth for Agent tool read_platform_example id=camera-preview
 * Runtime bridge: src/lib/runtime/cameraBridge.ts
 *
 * Host opens the camera and transfers ImageBitmap frames to the light app.
 * Draw them yourself; custom vision / palm logic also uses this path.
 * Host find-face / objects use sepzok.detect — do not invent face detection in the iframe.
 * Still photos stay on sepzok.media.pick.
 *
 * Studio preview and the installed app both inject this bridge.
 * Live-camera failure is permission or busy — not a missing preview host.
 * If this device has no camera, the host may use another of your devices after they allow it (same start/subscribe).
 * Forbidden: iframe getUserMedia / allow=camera / JPEG / data URL transfer.
 * If createImageBitmap is unavailable → { ok:false, reason:'unsupported' }. Do not fall back to a still photo.
 * Always frame.bitmap.close() when done.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-camera',
 *       capabilities: ['camera_preview'],
 *       description: 'Live camera',
 *     }],
 *   })
 */
function hasSepzokCamera() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.camera &&
    typeof sepzok.camera.start === 'function' &&
    typeof sepzok.camera.subscribe === 'function' &&
    typeof sepzok.camera.stop === 'function'
  )
}

function requireCamera() {
  if (!hasSepzokCamera()) {
    throw new Error('sepzok.camera is not injected')
  }
}

async function startLivePreview(canvas, facing) {
  requireCamera()
  var started = await sepzok.camera.start({
    facing: facing === 'environment' ? 'environment' : 'user',
    maxEdge: 480,
  })
  if (!started || started.ok === false) {
    throw new Error((started && started.reason) || 'Could not open the camera')
  }
  var ctx = canvas.getContext('2d')
  return sepzok.camera.subscribe(function (frame) {
    var bitmap = frame && frame.bitmap
    if (!bitmap) return
    try {
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      ctx.drawImage(bitmap, 0, 0)
    } finally {
      if (typeof bitmap.close === 'function') bitmap.close()
    }
  })
}

async function stopLivePreview() {
  if (!hasSepzokCamera()) return
  await sepzok.camera.stop()
}

void startLivePreview
void stopLivePreview
