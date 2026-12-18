/**
 * Sepzok platform example: sepzok.video.edit
 * Source of truth for Agent tool read_platform_example id=video-edit
 * Runtime bridge: src/lib/runtime/videoBridge.ts
 *
 * On-device video edit. The host picks clips from the album — do not send
 * pixels or bytes through JS.
 * op:
 * - sideBySide: place two clips left and right (half-frame crop, not a 0.5 scale)
 * - trim: cut a range; needs startMs / endMs
 * - concat: join two clips end to end
 * Cancelled → { cancelled: true }, not a failure.
 * Success saves to the album and returns { uri, name, mime, durationMs, width, height }.
 *
 * Forbidden: iframe capture / Canvas+MediaRecorder / FFmpeg / dataUrl or bytes.
 * Preview or web without the bridge → honest error, no silent cloud fallback.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-video',
 *       capabilities: ['edit'],
 *       description: 'On-device video edit',
 *     }],
 *   })
 */
function hasSepzokVideoEdit() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.video &&
    typeof sepzok.video.edit === 'function'
  )
}

function requireVideo() {
  if (!hasSepzokVideoEdit()) {
    throw new Error('sepzok.video.edit is unavailable. Use video edit in the installed app.')
  }
}

async function editSideBySide() {
  requireVideo()
  return sepzok.video.edit({ op: 'sideBySide' })
}

async function editTrim(startMs, endMs) {
  requireVideo()
  return sepzok.video.edit({ op: 'trim', startMs: startMs, endMs: endMs })
}

async function editConcat() {
  requireVideo()
  return sepzok.video.edit({ op: 'concat' })
}

void editSideBySide
void editTrim
void editConcat
