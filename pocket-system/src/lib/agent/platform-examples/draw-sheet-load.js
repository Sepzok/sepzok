/**
 * Sepzok platform example: load a sepzok-draw sprite sheet
 * Source of truth for Agent tool read_platform_example id=draw-sheet-load
 *
 * sprite_build({ prompt, kind: 'sheet' }) → install_generated_sprite({ name })
 * → read_file data URL。帧表在工具摘要 sheet.frames，或 sepzok.draw.sprite_build 的 sheet。
 * srcdoc 禁相对 ./assets/*.png。
 */
function drawSheetFrame(canvas, dataUrl, frame) {
  if (!dataUrl || dataUrl.indexOf('data:image/png') !== 0) {
    throw new Error('需要图集 data URL，勿用相对 ./assets/*.png')
  }
  var img = new Image()
  img.onload = function () {
    var ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 不可用')
    var x = frame && frame.x ? frame.x : 0
    var y = frame && frame.y ? frame.y : 0
    var w = frame && frame.w ? frame.w : img.width
    var h = frame && frame.h ? frame.h : img.height
    canvas.width = w
    canvas.height = h
    ctx.drawImage(img, x, y, w, h, 0, 0, w, h)
  }
  img.src = dataUrl
}

void drawSheetFrame
