/**
 * Sepzok platform example: character face morphs (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-avatar-face
 *
 * Prefer ensure_asset_module({ id: 'character-kit' }) → lib/characterKit.js
 * createHero({ face, skin }) 同步（procedural）。face 键 0..1，缺省 0.5。
 * 拖滑条用 hero.setFace(partial)，勿整模重建。look/variant/skin 才 createHero。
 * 环境用 PocketWebGLPretty.applySkyAndEnv({ preset }) + loadPbrMaps。
 * HTML: three → starterAssets → prettyPipeline → characterKit → main
 */
function mountAvatar(scene) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCharacter === 'undefined') {
    throw new Error('需先加载 three.min.js 与 characterKit.js')
  }
  var keys = PocketWebGLCharacter.faceKeys || []
  if (keys.indexOf('eyeScale') < 0) {
    throw new Error('character-kit 过旧：需要 faceKeys / setFace')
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
  // 环境：PocketWebGLPretty.applySkyAndEnv(scene, renderer, { preset: 'dusk' })
  // 地面：loadPbrMaps({ albedo: 'ground.dirt.albedo', roughness: 'ground.dirt.roughness', normal: 'ground.dirt.normal' })
  return hero
}

void mountAvatar
