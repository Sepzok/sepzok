/**
 * Sepzok platform example: MOBA lite loop (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-moba-loop
 *
 * Patterns (see official template webgl-moba / webgl-scene-moba):
 * three lanes + tower / nexus push order, minion waves, hero QWER cooldowns,
 * last-hit gold/XP, local bot laners, shop in fountain, minimap + kill feed,
 * sepzok.device keepAwake/vibrate, visibility pause, preferredOrientation landscape.
 * Offline bots only — no online matchmaking / full engine.
 * HTML order: three → starterAssets → prettyPipeline → sfxAssets → characterKit → main
 */

var WAVE_SEC = 30

function canHitTower(attacker, tower, structures) {
  // Clear outer before inner on same lane; nexus after all inners down.
  if (tower.kind === 'nexus') {
    return !structures.some(function (s) {
      return s.alive && s.team === tower.team && s.kind === 'tower' && /-i$/.test(s.id)
    })
  }
  if (tower.kind === 'tower' && /-i$/.test(tower.id)) {
    var outer = structures.find(function (s) {
      return s.team === tower.team && s.lane === tower.lane && /-o$/.test(s.id)
    })
    return !outer || !outer.alive
  }
  return true
}

function spawnLaneWave(createMinion, lanes) {
  lanes.forEach(function (lane) {
    for (var i = 0; i < 3; i++) {
      createMinion('ally', lane)
      createMinion('enemy', lane)
    }
  })
}

function tickHeroCds(hero, dt) {
  ;['q', 'w', 'e', 'r'].forEach(function (k) {
    hero.cds[k] = Math.max(0, hero.cds[k] - dt)
  })
  hero.atkCd = Math.max(0, hero.atkCd - dt)
}

void WAVE_SEC
void canHitTower
void spawnLaneWave
void tickHeroCds
