/**
 * Sepzok platform example: sepzok.camera live frames
 * Source of truth for Agent tool read_platform_example id=camera-preview
 * Runtime bridge: src/lib/runtime/cameraBridge.ts
 *
 * 宿主开镜，把帧过户给轻应用（ImageBitmap）。游戏自己画、自己做手掌或自定义视觉。
 * 找脸 / 物体走 sepzok.detect，不要在 iframe 里自造人脸检测。
 * 拍一张仍走 sepzok.media.pick。
 *
 * Studio 预览与安装运行都注入这条桥；开镜失败只处理权限或占用。
 * 本机没有可用相机时，宿主可经「我的设备」同意后拉对端画面再过户 ImageBitmap（同一套 start/subscribe）。
 * 禁止：iframe getUserMedia / allow=camera / JPEG / data URL 过户。
 * createImageBitmap 不可用 → { ok:false, reason:'unsupported' }，不要改走拍照。
 * 用完必须 frame.bitmap.close()。
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-camera',
 *       capabilities: ['camera_preview'],
 *       description: '实时开镜',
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
    throw new Error('sepzok.camera 未注入')
  }
}

async function startLivePreview(canvas, facing) {
  requireCamera()
  var started = await sepzok.camera.start({
    facing: facing === 'environment' ? 'environment' : 'user',
    maxEdge: 480,
  })
  if (!started || started.ok === false) {
    throw new Error((started && started.reason) || '无法开镜')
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
