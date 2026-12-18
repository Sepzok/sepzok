/**
 * Sepzok platform example: sepzok-draw actor-parts layers
 * Source of truth for Agent tool read_platform_example id=draw-actor-parts
 *
 * sprite_build({ prompt, kind: 'actor-parts' }) 按图层导出透明 PNG。
 * 交给现有 2D 角色工坊导入链；不要在轻应用里重做绑骨界面。
 * srcdoc 禁相对 ./assets/*.png。
 */
function partsFromBuild(result) {
  if (!result || !result.parts || !result.parts.length) {
    throw new Error('没有分层 PNG：请 sprite_build({ kind: "actor-parts" })')
  }
  return result.parts.map(function (part) {
    if (!part.pngBase64) throw new Error('分层缺少像素')
    return {
      name: part.name || 'layer',
      dataUrl: 'data:image/png;base64,' + part.pngBase64,
    }
  })
}

void partsFromBuild
