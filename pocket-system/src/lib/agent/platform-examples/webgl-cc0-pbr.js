/**
 * Sepzok platform example: Poly Haven CC0 PBR (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-cc0-pbr
 *
 * Optional asset pack — list_asset_kits → ensure_asset_module({ id: 'cc0-pbr' })
 * （先确认已安装）→ lib/cc0Pbr.js → PocketWebGLCc0Pbr.
 * 禁 write_file/edit_file/delete_file 该 lib。
 * Mats: grass · dirt · sand · stone · brick · wood · metal · paint · roof ·
 * asphalt · snow · foliage · cobble · castle · bark · rust · tiles.
 * maps(id) / apply(material,id,{quality,repeat}).
 * License CC0-1.0（Poly Haven）。禁运行时直连 dl.polyhaven.org。
 */
function paintCc0PbrGround(mesh) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCc0Pbr === 'undefined') {
    throw new Error('需 three.min.js + ensure_asset_module({ id: "cc0-pbr" })')
  }
  PocketWebGLCc0Pbr.apply(mesh.material, 'grass', {
    quality: 'medium',
    repeat: 4,
  })
  return PocketWebGLCc0Pbr.listMats()
}

void paintCc0PbrGround
