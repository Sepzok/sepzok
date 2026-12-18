/**
 * Sepzok platform example: enemy kit (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-enemy-kit
 *
 * ensure_asset_module({ id: 'enemy-kit' }) → lib/enemyKit.js → PocketWebGLEnemy.
 * createEnemy({ kind, quality }): grunt · flyer · brute (own skeleton/outline, not a recolored createHero).
 * Clips: idle · walk · hit · death. Qualities: low | medium | high. Default medium.
 * Requires THREE. Unknown kind / quality throws.
 */
function mountEnemy(scene) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLEnemy === 'undefined') {
    throw new Error('Load three.min.js and enemyKit.js first')
  }
  var kinds = PocketWebGLEnemy.list()
  var row = []
  for (var i = 0; i < kinds.length; i++) {
    var e = PocketWebGLEnemy.createEnemy({
      kind: kinds[i],
      quality: 'medium',
    })
    e.root.position.set((i - 1) * 1.6, 0, 0)
    e.setClip('idle')
    scene.add(e.root)
    row.push(e)
  }
  return row
}

void mountEnemy
