/**
 * Sepzok platform example: skinned character kit (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-character-kit
 *
 * Prefer ensure_asset_module({ id: 'character-kit' }) → lib/characterKit.js
 * （包内已含 GLTFLoader + embeds + PocketWebGLCharacter）。
 * procedural：createHero({ quality, look, variant, face, skin }) 同步；一体躯干+描边+换装。
 * 捏脸：face 键 0..1（eyeScale/eyeGap/eyeY/brow/nose/mouth/jaw/ear），之后 hero.setFace(partial)。
 * embedded：必须 createHeroAsync（GLTFLoader.parse 异步；禁止假同步）。
 * embeds 须含 inverseBindMatrices；加载后仍挂 face/gear（look×variant）。
 * Qualities: low | medium | high. Sources: procedural | embedded.
 * Clips: idle · walk · run · attack · hit · death.
 * Looks: adventurer | scout | mage | tank | runner.
 * Variants: slim | default | heavy.
 * No relative .glb — embedded uses in-module glTF JSON.
 * HTML: three → characterKit → main
 */
function mountHero(scene) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCharacter === 'undefined') {
    throw new Error('需先加载 three.min.js 与 characterKit.js')
  }
  var hero = PocketWebGLCharacter.createHero({
    color: 0xd8efe8,
    accent: 0xf0b429,
    look: 'adventurer',
    variant: 'default',
    quality: 'medium',
    source: 'procedural',
  })
  scene.add(hero.root)
  // embedded（同一套英雄，glTF 路径；勿当「更高模」）:
  // PocketWebGLCharacter.createHeroAsync({ source: 'embedded', quality: 'medium', look: 'adventurer' })
  //   .then(function (h) { scene.add(h.root) })
  // hero.setClip('run'|'attack'|'hit'|'death'); hero.setMoving(true); hero.update(dt)
  // PocketWebGLCharacter.qualities / .sources / .looks / .variants
  return hero
}

void mountHero
