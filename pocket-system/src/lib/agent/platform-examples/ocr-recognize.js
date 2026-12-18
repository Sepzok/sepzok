/**
 * Sepzok platform example: sepzok.ocr.recognize
 * Source of truth for Agent tool read_platform_example id=ocr-recognize
 * Runtime bridge: src/lib/runtime/ocrBridge.ts
 *
 * 本机识字。同一条 API，两种取图（不要拆成两个 id）：
 * - album：宿主相册选一张图再识字
 * - camera：打开系统相机取景，用户点快门后再识字
 *   （这就是「开着摄像头、对准、点按钮识别」）
 * 产品形态：两个按钮，或动作表「拍照 / 从相册选择」。
 * 取消或未识别出字 → text 为空串，不当失败。
 *
 * 禁止：iframe getUserMedia / 逐帧识字 / 自造 live API /
 * 把像素交给 recognize / sepzok.ai 或云端识字。
 * 实时画面用 sepzok.camera；宿主找脸 / 物体用 sepzok.detect，不要在 iframe 自造人脸。
 * 缺模型就如实报错，勿静默走云。勿硬编码 Key。
 * 引导去 设置 → 语音与模型 下载（引擎会随模型一起装）。
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-ocr',
 *       capabilities: ['recognize'],
 *       description: '本机识字',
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
    throw new Error('当前无 sepzok.ocr.recognize。请在安装版设置 → 语音与模型下载模型（引擎会随模型一起装）。')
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

/** kind 来自动作表或两个按钮：只接受 'camera' | 'album' */
async function chooseThenRecognize(kind) {
  if (kind === 'camera') return recognizeFromCamera()
  if (kind === 'album') return recognizeFromAlbum()
  throw new Error('请从相册或相机选一张图。')
}

void recognizeFromAlbum
void recognizeFromCamera
void chooseThenRecognize
