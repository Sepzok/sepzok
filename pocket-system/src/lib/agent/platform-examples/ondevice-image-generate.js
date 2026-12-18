/**
 * Sepzok platform example: sepzok.image.generate
 * Source of truth for Agent tool read_platform_example id=ondevice-image-generate
 * Runtime bridge: src/lib/runtime/imageBridge.ts
 *
 * On-device image generation only. Do not call sepzok.ai or cloud image APIs.
 * Never hardcode API keys — requestCapabilities sepzok-image / image_generation.
 * Missing pack or engine → honest error, no silent cloud fallback.
 * Ask the user to open 设置 → 语音与模型 and download the pack（引擎会随模型一起装）.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-image',
 *       capabilities: ['image_generation'],
 *       description: '本机出图',
 *     }],
 *   })
 */
function hasSepzokImageGenerate() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.image &&
    typeof sepzok.image.generate === 'function'
  )
}

async function generateOnDeviceImage(prompt, size) {
  if (!hasSepzokImageGenerate()) {
    throw new Error('当前无 sepzok.image.generate。请在安装版设置 → 语音与模型下载模型（引擎会随模型一起装）。')
  }
  if (!prompt || !String(prompt).trim()) {
    throw new Error('请写要画的内容')
  }
  var result = await sepzok.image.generate({
    prompt: String(prompt).trim(),
    size: size || 512,
    steps: 4,
    cfg: 1,
  })
  var data = (result && result.result) || result
  var png = data && (data.pngBase64 || data.b64_json)
  if (!png) throw new Error('本机出图没有返回图片')
  return png
}

void generateOnDeviceImage
