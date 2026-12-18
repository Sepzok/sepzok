/**
 * Sepzok platform example: Poly Haven CC0 HDRI skies (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-cc0-hdri
 *
 * Optional asset pack — list_asset_kits → ensure_asset_module({ id: 'cc0-hdri' })
 * (when installed) → lib/cc0Hdri.js → PocketWebGLCc0Hdri.
 * Ids: cc0.hdri.day|sunset|night|studio|forest|overcast|snow.
 * applySky(scene,id,{quality,renderer}) sets background + optional PMREM environment.
 * License CC0-1.0 (Poly Haven). Do not hit dl.polyhaven.org at runtime.
 */
function applyCc0Sky(scene, renderer) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCc0Hdri === 'undefined') {
    throw new Error('Need three.min.js + ensure_asset_module({ id: "cc0-hdri" })')
  }
  PocketWebGLCc0Hdri.applySky(scene, 'cc0.hdri.sunset', {
    quality: 'medium',
    renderer: renderer,
  })
  return PocketWebGLCc0Hdri.list()
}

void applyCc0Sky
