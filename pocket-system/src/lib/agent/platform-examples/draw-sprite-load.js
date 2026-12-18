/**
 * Sepzok platform example: load a sepzok-draw sprite (Studio Agent)
 * Source of truth for Agent tool read_platform_example id=draw-sprite-load
 *
 * Studio Agent: sprite_build({ prompt }) → install_generated_sprite({ name }) →
 *   read_file('assets/{name}.png') 得到 data URL → 本函数。
 * Light app runtime: sepzok.draw.sprite_build({ prompt }) 返回 pngBase64，
 *   再拼 data:image/png;base64,… （须已授权画素材）。
 * srcdoc 禁相对 ./assets/*.png。
 */
function dataUrlFromSprite(pngBase64) {
  if (!pngBase64) throw new Error('缺少 pngBase64：先 sprite_build 或 sepzok.draw.sprite_build')
  return 'data:image/png;base64,' + pngBase64
}

function drawSpriteOnCanvas(canvas, dataUrl, onReady) {
  if (!dataUrl || dataUrl.indexOf('data:image/png') !== 0) {
    throw new Error('需要 install_generated_sprite 的 data URL，勿用相对 ./assets/*.png')
  }
  var img = new Image()
  img.onload = function () {
    var ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 不可用')
    canvas.width = img.width
    canvas.height = img.height
    ctx.drawImage(img, 0, 0)
    if (onReady) onReady(img)
  }
  img.onerror = function () {
    throw new Error('贴图加载失败')
  }
  img.src = dataUrl
}

void dataUrlFromSprite
void drawSpriteOnCanvas
