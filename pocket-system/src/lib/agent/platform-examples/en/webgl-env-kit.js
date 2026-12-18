/**
 * Sepzok platform example: environment kit (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-env-kit
 *
 * ensure_asset_module({ id: 'env-kit' }) → lib/envKit.js → PocketWebGLEnv.
 * spawn(id, { quality }): ruin_pillar · arch · platform · bridge_seg · bush_clump · crystal_spire
 * Qualities: low | medium | high (triangle budget). Default medium. Unknown id throws.
 * Requires THREE. Meshes include position+normal+uv. API mirrors props-kit.
 */
function placeEnv(scene) {
  if (typeof PocketWebGLEnv === 'undefined') {
    throw new Error('Missing PocketWebGLEnv: inline lib/envKit.js')
  }
  var ids = PocketWebGLEnv.list()
  for (var i = 0; i < ids.length; i++) {
    var p = PocketWebGLEnv.spawn(ids[i], { scale: 0.85, quality: 'medium' })
    p.position.set((i - 2.5) * 2.2, 0, 0)
    scene.add(p)
  }
}

void placeEnv
