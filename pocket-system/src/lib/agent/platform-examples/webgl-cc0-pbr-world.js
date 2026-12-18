/**
 * Sepzok platform example: Poly Haven genre PBR packs (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-cc0-pbr-world
 *
 * Optional asset packs — list_asset_kits → ensure_asset_module
 * id: cc0-pbr-nature|urban|interior|scifi|fantasy|horror|arid|industrial
 * （先确认已安装）→ lib/cc0PbrNature.js 等 → PocketWebGLCc0PbrNature.apply 等。
 * 每包 10 张 photogrammetry PBR（albedo/normal/rough × low/medium/high）。
 * License CC0-1.0（Poly Haven）。禁运行时直连 dl.polyhaven.org。
 */
function paintGenreGround(mesh) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCc0PbrNature === 'undefined') {
    throw new Error('需 three.min.js + ensure_asset_module({ id: "cc0-pbr-nature" })')
  }
  PocketWebGLCc0PbrNature.apply(mesh.material, 'leaves', {
    quality: 'medium',
    repeat: 4,
  })
  return PocketWebGLCc0PbrNature.listMats()
}

void paintGenreGround
