/**
 * Sepzok platform example: WAV SFX pack (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-sfx-kit
 *
 * Prefer ensure_asset_module({ id: 'sfx-core' }) → lib/sfxAssets.js → PocketWebGLSfx.
 * quality: low|medium (default medium).
 * Relative ./sfx.mp3 invalid — use url(id) / createPlayer({ quality }). Unknown id throws.
 * Legacy + new: sfx.reload · sfx.dash · sfx.heal · sfx.block · sfx.menu_open ·
 * sfx.whoosh · sfx.explosion_soft · sfx.ui_confirm
 */
function wireSfx(buttonEl) {
  if (typeof PocketWebGLSfx === 'undefined') {
    throw new Error('Missing PocketWebGLSfx: ensure_asset_module({ id: "sfx-core" })')
  }
  var player = PocketWebGLSfx.createPlayer({ quality: 'medium' })
  buttonEl.addEventListener('click', function () {
    player.unlock()
    player.play('sfx.ui_confirm')
  })
  return player
}

void wireSfx
