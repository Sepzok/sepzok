/**
 * Sepzok platform example: VFX kit (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-vfx-kit
 *
 * 先用 list_asset_kits 确认已安装，再 ensure_asset_module({ id: 'vfx-kit' })（可选素材插件）
 * → lib/vfxKit.js → PocketWebGLVfx。quality: low|medium|high（默认 medium）。
 * 禁 write_file/edit_file/delete_file 该 lib。
 * Textures: vfx.muzzle · ring · trail · spark · smoke · aoe (alpha).
 * spawnBurst(scene, id, opts) attaches sprites; unknown id throws.
 */
function burst(scene) {
  if (typeof PocketWebGLVfx === 'undefined') {
    throw new Error('缺少 PocketWebGLVfx：请先 list_asset_kits，再 ensure_asset_module({ id: "vfx-kit" })')
  }
  var handle = PocketWebGLVfx.spawnBurst(scene, 'vfx.spark', {
    x: 0,
    y: 1,
    z: 0,
    count: 10,
    quality: 'medium',
  })
  // each frame: if (!handle.update(dt)) done
  return handle
}

void burst
