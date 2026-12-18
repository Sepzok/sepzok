/**
 * Sepzok platform example: sepzok.detect.watch
 * Source of truth for Agent tool read_platform_example id=detect-watch
 * Runtime bridge: src/lib/runtime/detectBridge.ts
 *
 * Live find-face and objects. onFrame has boxes only, never an image.
 * If the app already called camera.start, watch only attaches inference — no second viewfinder.
 * No live preview → need_live_preview. Do not silently fall back to a still photo.
 *
 * Forbidden: iframe getUserMedia / sending pixels / dataUrl / detectFrame / DIY per-rAF inference.
 * Boxes map to the transferred bitmap full frame, or the host overlay cover-visible area.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-detect',
 *       capabilities: ['detect', 'watch'],
 *       description: 'Find faces and objects',
 *     }],
 *   })
 */
function hasSepzokDetectWatch() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.detect &&
    typeof sepzok.detect.watch === 'function' &&
    typeof sepzok.detect.stop === 'function'
  )
}

function requireDetectWatch() {
  if (!hasSepzokDetectWatch()) {
    throw new Error('sepzok.detect.watch is not available. Download a find-face or object pack in Settings → Speech and models.')
  }
}

async function watchBoxes(onBoxes, kinds) {
  requireDetectWatch()
  var started = await sepzok.detect.watch({
    kinds: kinds,
    onFrame: function (frame) {
      var boxes = frame && Array.isArray(frame.boxes) ? frame.boxes : []
      onBoxes(boxes)
    },
  })
  if (!started || started.ok === false) {
    throw new Error((started && started.reason) || 'Could not start live detect')
  }
}

async function stopWatch() {
  if (!hasSepzokDetectWatch()) return
  await sepzok.detect.stop()
}

void watchBoxes
void stopWatch
