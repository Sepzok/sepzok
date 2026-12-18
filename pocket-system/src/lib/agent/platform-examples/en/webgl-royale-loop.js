/**
 * Sepzok platform example: battle-royale lite loop (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-royale-loop
 *
 * Patterns (see official template webgl-royale / webgl-scene-royale):
 * shrinking safe zone + outside damage, N bots with simple aggro AI,
 * loot crates (heal/ammo), hitscan/projectile fire, minimap, kill feed,
 * skinned heroes + SFX pack, sepzok.device keepAwake/vibrate, visibility pause.
 * Offline bots only — no online matchmaking.
 * set_meta({ preferredOrientation: 'landscape', themeColor, colorScheme }).
 * HTML order: three → starterAssets → prettyPipeline → sfxAssets → characterKit → main
 */

var MAP_R = 40
var ZONE_DMG_PER_S = 12

function shrinkZone(state, dt) {
  // state: { r, targetR, cx, cz, timer, phase }
  state.timer -= dt
  if (state.timer <= 0 && state.phase < 4) {
    state.phase += 1
    state.targetR = Math.max(6, state.r * 0.62)
    state.cx += (Math.random() - 0.5) * 4
    state.cz += (Math.random() - 0.5) * 4
    state.timer = 16 + state.phase * 2
  }
  if (state.r > state.targetR) {
    state.r = Math.max(state.targetR, state.r - dt * (1.2 + state.phase * 0.35))
  }
  return state
}

function outsideZoneDamage(actor, zone, dt, onDamage) {
  var d = Math.hypot(actor.x - zone.cx, actor.z - zone.cz)
  if (d <= zone.r) return
  onDamage(actor, ZONE_DMG_PER_S * dt)
}

/** Bot: chase nearest foe in range else wander toward zone center. */
function updateBotAi(bot, foes, zone, dt) {
  var nearest = null
  var best = 1e9
  for (var i = 0; i < foes.length; i++) {
    var f = foes[i]
    if (!f.alive || f === bot) continue
    var d = Math.hypot(f.x - bot.x, f.z - bot.z)
    if (d < best) {
      best = d
      nearest = f
    }
  }
  if (nearest && best < 16) {
    bot.tx = nearest.x
    bot.tz = nearest.z
    bot.aimYaw = Math.atan2(nearest.x - bot.x, nearest.z - bot.z)
    if (best < 12 && Math.random() < dt * 1.4) bot.tryFire()
  } else {
    bot.tx = zone.cx + (Math.random() - 0.5) * zone.r * 0.5
    bot.tz = zone.cz + (Math.random() - 0.5) * zone.r * 0.5
  }
  void MAP_R
}

void shrinkZone
void outsideZoneDamage
void updateBotAi
