/**
 * Sepzok platform example: load a sepzok-draw sprite (Studio Agent)
 * Source of truth for Agent tool read_platform_example id=draw-sprite-load
 *
 * Studio Agent: sprite_build({ prompt }) → install_generated_sprite({ name }) →
 *   read_file('assets/{name}.png') yields a data URL → this function.
 * Light app runtime: sepzok.draw.sprite_build({ prompt }) returns pngBase64,
 *   then prefix data:image/png;base64,… (Draw assets must already be granted).
 * srcdoc forbids relative ./assets/*.png.
 */
function dataUrlFromSprite(pngBase64) {
  if (!pngBase64) throw new Error('Missing pngBase64: sprite_build or sepzok.draw.sprite_build first')
  return 'data:image/png;base64,' + pngBase64
}

function drawSpriteOnCanvas(canvas, dataUrl, onReady) {
  if (!dataUrl || dataUrl.indexOf('data:image/png') !== 0) {
    throw new Error('Need the install_generated_sprite data URL; do not use relative ./assets/*.png')
  }
  var img = new Image()
  img.onload = function () {
    var ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available')
    canvas.width = img.width
    canvas.height = img.height
    ctx.drawImage(img, 0, 0)
    if (onReady) onReady(img)
  }
  img.onerror = function () {
    throw new Error('Sprite failed to load')
  }
  img.src = dataUrl
}

void dataUrlFromSprite
void drawSpriteOnCanvas
