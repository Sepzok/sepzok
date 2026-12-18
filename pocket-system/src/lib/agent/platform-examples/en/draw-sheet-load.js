/**
 * Sepzok platform example: load a sepzok-draw sprite sheet
 * Source of truth for Agent tool read_platform_example id=draw-sheet-load
 *
 * sprite_build({ prompt, kind: 'sheet' }) → install_generated_sprite({ name })
 * → read_file data URL. Frame table is in the tool summary sheet.frames, or sepzok.draw.sprite_build sheet.
 * srcdoc forbids relative ./assets/*.png.
 */
function drawSheetFrame(canvas, dataUrl, frame) {
  if (!dataUrl || dataUrl.indexOf('data:image/png') !== 0) {
    throw new Error('Need a sheet data URL; do not use relative ./assets/*.png')
  }
  var img = new Image()
  img.onload = function () {
    var ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available')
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
