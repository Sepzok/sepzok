/**
 * Sepzok platform example: sepzok.detect.detect
 * Source of truth for Agent tool read_platform_example id=detect-still
 * Runtime bridge: src/lib/runtime/detectBridge.ts
 *
 * 本机找脸与物体，只出框。同一条 API，两种取图（不要拆成脸/物体两个 id）：
 * - album：宿主相册选一张图
 * - camera：系统相机点快门后再识别
 * kinds 缺省跑已安装包；显式点了但未装 → 如实报错，不静默少跑、不走云。
 * 取消 → boxes 空数组 + cancelled，不当失败。
 *
 * 禁止：iframe getUserMedia / 传像素 / dataUrl / detectFrame / 自造人脸。
 * 缺包去 设置 → 语音与模型。
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-detect',
 *       capabilities: ['detect'],
 *       description: '找脸与物体',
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
    throw new Error('当前无 sepzok.detect。请在安装版设置 → 语音与模型下载找脸或物体包。')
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

/** kind 来自动作表：只接受 'camera' | 'album' */
async function chooseThenDetect(kind, kinds) {
  if (kind === 'camera') return detectFromCamera(kinds)
  if (kind === 'album') return detectFromAlbum(kinds)
  throw new Error('请从相册或相机选一张图。')
}

void detectFromAlbum
void detectFromCamera
void chooseThenDetect
