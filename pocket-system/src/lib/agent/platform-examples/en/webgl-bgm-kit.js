/**
 * Sepzok platform example: procedural BGM kit (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-bgm-kit
 *
 * ensure_asset_module({ id: 'bgm-kit' }) → lib/bgmKit.js → PocketWebGLBgm.
 * Themes: explore · battle · victory · tension (looping arrangements, not beeps).
 * Qualities: low | medium | high via createPlayer({ quality }). Default medium.
 * unlock() in user gesture; unknown theme / quality throws.
 */
function wireBgm(buttonEl) {
  if (typeof PocketWebGLBgm === 'undefined') {
    throw new Error('Missing PocketWebGLBgm: inline lib/bgmKit.js')
  }
  var player = PocketWebGLBgm.createPlayer({ quality: 'medium' })
  var i = 0
  var themes = PocketWebGLBgm.list()
  buttonEl.addEventListener('click', function () {
    player.unlock()
    player.play(themes[i % themes.length])
    i++
  })
  return player
}

void wireBgm
