/**
 * Sepzok platform example: tower-defense wave loop (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-defense-loop
 *
 * Patterns (see official template webgl-defense / webgl-scene-defense):
 * grid buildable cells vs fixed PATH, place/upgrade towers, wave spawner,
 * creeps follow waypoints, tower range + projectile DPS, core lives,
 * noon sky/IBL via PocketWebGLPretty, PocketWebGLSfx, visibility pause,
 * localStorage best wave, vibrate on core loss.
 * Offline single-player — no multiplayer / map editor store.
 * set_meta({ preferredOrientation: 'landscape', themeColor, colorScheme }).
 * HTML order: three → starterAssets → prettyPipeline → sfxAssets → main
 */

var COST_BUILD = 25
var COST_UP = 35
var STORAGE_KEY = 'sepzok-webgl-defense-bestWave'

function loadBestWave() {
  try {
    var n = parseInt(localStorage.getItem(STORAGE_KEY) || '1', 10)
    return Number.isFinite(n) && n > 0 ? n : 1
  } catch (e) {
    return 1
  }
}

function saveBestWave(n) {
  try {
    localStorage.setItem(STORAGE_KEY, String(n))
  } catch (e) {
    /* quota */
  }
}

/** Advance creep along PATH waypoints; return true if reached core. */
function advanceCreep(creep, path, dt) {
  var target = path[Math.min(creep.pathI + 1, path.length - 1)]
  var dx = target[0] - creep.x
  var dz = target[1] - creep.z
  var dist = Math.hypot(dx, dz)
  if (dist < 0.08) {
    creep.pathI += 1
    return creep.pathI >= path.length - 1
  }
  var step = Math.min(dist, creep.speed * dt)
  creep.x += (dx / dist) * step
  creep.z += (dz / dist) * step
  return false
}

function pickTowerTarget(tower, creeps) {
  var best = null
  var bestD = tower.range
  for (var i = 0; i < creeps.length; i++) {
    var c = creeps[i]
    if (!c.alive) continue
    var d = Math.hypot(c.x - tower.gx, c.z - tower.gz)
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best
}

void COST_BUILD
void COST_UP
void loadBestWave
void saveBestWave
void advanceCreep
void pickTowerTarget
