/**
 * Sepzok platform example: sepzok.image.generate
 * Source of truth for Agent tool read_platform_example id=ondevice-image-generate
 * Runtime bridge: src/lib/runtime/imageBridge.ts
 *
 * On-device image generation only. Do not call sepzok.ai or cloud image APIs.
 * Never hardcode API keys — requestCapabilities sepzok-image / image_generation.
 * Missing pack or engine → honest error, no silent cloud fallback.
 * Ask the user to open Settings → Speech and models and download the pack (the engine installs with the model).
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-image',
 *       capabilities: ['image_generation'],
 *       description: 'On-device image generation',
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
    throw new Error('sepzok.image.generate is not available here. In the installed app, Settings → Speech and models, download a model (the engine installs with it).')
  }
  if (!prompt || !String(prompt).trim()) {
    throw new Error('Write what to draw')
  }
  var result = await sepzok.image.generate({
    prompt: String(prompt).trim(),
    size: size || 512,
    steps: 4,
    cfg: 1,
  })
  var data = (result && result.result) || result
  var png = data && (data.pngBase64 || data.b64_json)
  if (!png) throw new Error('On-device image generation returned no image')
  return png
}

void generateOnDeviceImage
