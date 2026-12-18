/**
 * Sepzok platform example: sepzok.detect.watch
 * Source of truth for Agent tool read_platform_example id=detect-watch
 * Runtime bridge: src/lib/runtime/detectBridge.ts
 *
 * 实时找脸与物体，onFrame 只有框，没有图。
 * 应用已经 camera.start 时只挂推理，不再盖一层取景。
 * 无预览 → need_live_preview，禁止改走静图。
 *
 * 禁止：iframe getUserMedia / 传像素 / dataUrl / detectFrame / 每 rAF 自造推理。
 * 框画在过户 bitmap 全幅，或宿主 overlay 的 cover 可见区。
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-detect',
 *       capabilities: ['detect', 'watch'],
 *       description: '找脸与物体',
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
    throw new Error('当前无 sepzok.detect.watch。请在安装版设置 → 语音与模型下载找脸或物体包。')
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
    throw new Error((started && started.reason) || '无法开始实时识别')
  }
}

async function stopWatch() {
  if (!hasSepzokDetectWatch()) return
  await sepzok.detect.stop()
}

void watchBoxes
void stopWatch
