/**
 * Sepzok platform example: half-body portraits (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-portrait-kit
 *
 * check list_asset_kits before ensure_asset_module({ id: 'portrait-kit' }) (optional asset plugin)
 * → lib/portraitKit.js → PocketWebGLPortrait.
 * Do not write_file/edit_file/delete_file that lib.
 * Ids: hero · ally · villain · merchant
 * Qualities: low@96 · medium@128 · high@192 (short side). Default medium.
 * url(id, { quality }). Unknown id / quality throws.
 */
function showPortrait(imgEl) {
  if (typeof PocketWebGLPortrait === 'undefined') {
    throw new Error('Missing PocketWebGLPortrait: check list_asset_kits before ensure_asset_module({ id: "portrait-kit" })')
  }
  imgEl.src = PocketWebGLPortrait.url('hero', { quality: 'medium' })
  return PocketWebGLPortrait.list()
}

void showPortrait
