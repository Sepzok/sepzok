/**
 * Sepzok platform example: Poly Haven CC0 PBR (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-cc0-pbr
 *
 * Optional asset pack — list_asset_kits → ensure_asset_module({ id: 'cc0-pbr' })
 * (when installed) → lib/cc0Pbr.js → PocketWebGLCc0Pbr.
 * Do not write_file/edit_file/delete_file that lib.
 * Mats: grass · dirt · sand · stone · brick · wood · metal · paint · roof ·
 * asphalt · snow · foliage · cobble · castle · bark · rust · tiles.
 * maps(id) / apply(material,id,{quality,repeat}).
 * License CC0-1.0 (Poly Haven). Do not hit dl.polyhaven.org at runtime.
 */
function paintCc0PbrGround(mesh) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCc0Pbr === 'undefined') {
    throw new Error('Need three.min.js + ensure_asset_module({ id: "cc0-pbr" })')
  }
  PocketWebGLCc0Pbr.apply(mesh.material, 'grass', {
    quality: 'medium',
    repeat: 4,
  })
  return PocketWebGLCc0Pbr.listMats()
}

void paintCc0PbrGround
