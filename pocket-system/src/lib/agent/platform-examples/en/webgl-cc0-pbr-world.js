/**
 * Sepzok platform example: Poly Haven genre PBR packs (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-cc0-pbr-world
 *
 * Optional asset packs — list_asset_kits → ensure_asset_module
 * id: cc0-pbr-nature|urban|interior|scifi|fantasy|horror|arid|industrial
 * (when installed) → lib/cc0PbrNature.js etc. → PocketWebGLCc0PbrNature.apply etc.
 * Each pack has 10 photogrammetry PBR maps (albedo/normal/rough × low/medium/high).
 * License CC0-1.0 (Poly Haven). Do not hit dl.polyhaven.org at runtime.
 */
function paintGenreGround(mesh) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCc0PbrNature === 'undefined') {
    throw new Error('Need three.min.js + ensure_asset_module({ id: "cc0-pbr-nature" })')
  }
  PocketWebGLCc0PbrNature.apply(mesh.material, 'leaves', {
    quality: 'medium',
    repeat: 4,
  })
  return PocketWebGLCc0PbrNature.listMats()
}

void paintGenreGround
