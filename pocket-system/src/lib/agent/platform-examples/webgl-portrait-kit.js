/**
 * Sepzok platform example: half-body portraits (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-portrait-kit
 *
 * 先用 list_asset_kits 确认已安装，再 ensure_asset_module({ id: 'portrait-kit' })（可选素材插件）
 * → lib/portraitKit.js → PocketWebGLPortrait.
 * 禁 write_file/edit_file/delete_file 该 lib。
 * Ids: hero · ally · villain · merchant
 * Qualities: low@96 · medium@128 · high@192 (short side). Default medium.
 * url(id, { quality }). Unknown id / quality throws.
 */
function showPortrait(imgEl) {
  if (typeof PocketWebGLPortrait === 'undefined') {
    throw new Error('缺少 PocketWebGLPortrait：请先 list_asset_kits，再 ensure_asset_module({ id: "portrait-kit" })')
  }
  imgEl.src = PocketWebGLPortrait.url('hero', { quality: 'medium' })
  return PocketWebGLPortrait.list()
}

void showPortrait
