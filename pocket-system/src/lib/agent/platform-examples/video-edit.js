/**
 * Sepzok platform example: sepzok.video.edit
 * Source of truth for Agent tool read_platform_example id=video-edit
 * Runtime bridge: src/lib/runtime/videoBridge.ts
 *
 * 本机视频剪辑。宿主相册选片，不要把像素或字节交给 JS。
 * op：
 * - sideBySide：两段左右拼（各取半幅，不是整帧缩到一半）
 * - trim：裁切一段，须 startMs / endMs
 * - concat：两段首尾接上
 * 取消 → { cancelled: true }，不当失败。
 * 成功存到相册，返回 { uri, name, mime, durationMs, width, height }。
 *
 * 禁止：iframe 自采视频 / Canvas+MediaRecorder / FFmpeg / 传 dataUrl 或字节。
 * 网页或预览没有桥 → 如实报错，勿静默走云。
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-video',
 *       capabilities: ['edit'],
 *       description: '本机视频剪辑',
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
    throw new Error('当前无 sepzok.video.edit。请在安装版使用视频剪辑。')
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
