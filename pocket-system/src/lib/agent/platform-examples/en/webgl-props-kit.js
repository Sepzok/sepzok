/**
 * Sepzok platform example: props kit (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-props-kit
 *
 * ensure_asset_module({ id: 'props-kit' }) → lib/propsKit.js → PocketWebGLProps.
 * spawn(id, { quality }): crate · crystal · tree · rock · tower_stub · blade · staff
 *   · barrel · barrel_fire · chest · lantern · fence · signpost · mushroom · ore_node
 * Qualities: low | medium | high (triangle budget). Default medium. Unknown id throws.
 * Requires THREE. Meshes include position+normal+uv.
 */
function placeProps(scene) {
  if (typeof PocketWebGLProps === 'undefined') {
    throw new Error('Missing PocketWebGLProps: inline lib/propsKit.js')
  }
  var ids = PocketWebGLProps.list()
  for (var i = 0; i < ids.length; i++) {
    var p = PocketWebGLProps.spawn(ids[i], { scale: 0.9, quality: 'medium' })
    p.position.set((i - 3) * 1.4, 0, 0)
    scene.add(p)
  }
}

void placeProps
