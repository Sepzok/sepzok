/**
 * Sepzok platform example: VFX kit (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-vfx-kit
 *
 * check list_asset_kits before ensure_asset_module({ id: 'vfx-kit' }) (optional asset plugin)
 * → lib/vfxKit.js → PocketWebGLVfx. quality: low|medium|high (default medium).
 * Do not write_file/edit_file/delete_file that lib.
 * Textures: vfx.muzzle · ring · trail · spark · smoke · aoe (alpha).
 * spawnBurst(scene, id, opts) attaches sprites; unknown id throws.
 */
function burst(scene) {
  if (typeof PocketWebGLVfx === 'undefined') {
    throw new Error('Missing PocketWebGLVfx: check list_asset_kits before ensure_asset_module({ id: "vfx-kit" })')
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
