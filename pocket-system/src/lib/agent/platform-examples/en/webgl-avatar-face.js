/**
 * Sepzok platform example: character face morphs (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-avatar-face
 *
 * Prefer ensure_asset_module({ id: 'character-kit' }) → lib/characterKit.js
 * createHero({ face, skin }) is sync (procedural). face keys 0..1, default 0.5.
 * Sliders use hero.setFace(partial); do not rebuild the whole mesh. Recreate only for look/variant/skin.
 * Environment: PocketWebGLPretty.applySkyAndEnv({ preset }) + loadPbrMaps.
 * HTML: three → starterAssets → prettyPipeline → characterKit → main
 */
function mountAvatar(scene) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCharacter === 'undefined') {
    throw new Error('Load three.min.js and characterKit.js first')
  }
  var keys = PocketWebGLCharacter.faceKeys || []
  if (keys.indexOf('eyeScale') < 0) {
    throw new Error('character-kit is too old: needs faceKeys / setFace')
  }
  var hero = PocketWebGLCharacter.createHero({
    look: 'adventurer',
    variant: 'default',
    quality: 'medium',
    source: 'procedural',
    skin: 0xe8c4a8,
    face: { eyeScale: 0.5, eyeGap: 0.5, nose: 0.5, mouth: 0.5 },
  })
  scene.add(hero.root)
  hero.setFace({ eyeScale: 0.8, jaw: 0.3 })
  // Env: PocketWebGLPretty.applySkyAndEnv(scene, renderer, { preset: 'dusk' })
  // Ground: loadPbrMaps({ albedo: 'ground.dirt.albedo', roughness: 'ground.dirt.roughness', normal: 'ground.dirt.normal' })
  return hero
}

void mountAvatar
