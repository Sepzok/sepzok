/**
 * Sepzok platform example: Poly Haven world HDRI skies (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-cc0-hdri-world
 *
 * Optional asset pack — list_asset_kits → ensure_asset_module({ id: 'cc0-hdri-world' })
 * (when installed) → lib/cc0HdriWorld.js → PocketWebGLCc0HdriWorld.
 * Ids: cc0.hdri.autumn|storm|workshop|hangar|studio2|bamboo|vault|coast|
 * farm|church|meadow|museum|ring|bath|parking|fort.
 * applySky(scene,id,{quality,renderer}) sets background + optional PMREM environment.
 * License CC0-1.0 (Poly Haven). Do not hit dl.polyhaven.org at runtime.
 */
function applyWorldSky(scene, renderer) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCc0HdriWorld === 'undefined') {
    throw new Error('Need three.min.js + ensure_asset_module({ id: "cc0-hdri-world" })')
  }
  PocketWebGLCc0HdriWorld.applySky(scene, 'cc0.hdri.workshop', {
    quality: 'medium',
    renderer: renderer,
  })
  return PocketWebGLCc0HdriWorld.list()
}

void applyWorldSky
