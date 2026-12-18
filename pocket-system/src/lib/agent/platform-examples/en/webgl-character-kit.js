/**
 * Sepzok platform example: skinned character kit (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-character-kit
 *
 * Prefer ensure_asset_module({ id: 'character-kit' }) → lib/characterKit.js
 * (pack already includes GLTFLoader + embeds + PocketWebGLCharacter).
 * procedural: createHero({ quality, look, variant, face, skin }) is sync; one-piece body + outline + outfits.
 * Face sculpt: face keys 0..1 (eyeScale/eyeGap/eyeY/brow/nose/mouth/jaw/ear), then hero.setFace(partial).
 * embedded: must use createHeroAsync (GLTFLoader.parse is async; no fake-sync).
 * embeds must include inverseBindMatrices; after load, face/gear still attach (look×variant).
 * Qualities: low | medium | high. Sources: procedural | embedded.
 * Clips: idle · walk · run · attack · hit · death.
 * Looks: adventurer | scout | mage | tank | runner.
 * Variants: slim | default | heavy.
 * No relative .glb — embedded uses in-module glTF JSON.
 * HTML: three → characterKit → main
 */
function mountHero(scene) {
  if (typeof THREE === 'undefined' || typeof PocketWebGLCharacter === 'undefined') {
    throw new Error('Load three.min.js and characterKit.js first')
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
  // embedded (same hero, glTF path; not a "higher-poly" stand-in):
  // PocketWebGLCharacter.createHeroAsync({ source: 'embedded', quality: 'medium', look: 'adventurer' })
  //   .then(function (h) { scene.add(h.root) })
  // hero.setClip('run'|'attack'|'hit'|'death'); hero.setMoving(true); hero.update(dt)
  // PocketWebGLCharacter.qualities / .sources / .looks / .variants
  return hero
}

void mountHero
