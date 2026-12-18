/**
 * Sepzok platform example: endless runner loop (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-runner-loop
 *
 * Patterns (see official template webgl-runner / webgl-scene-runner):
 * fixed lanes + swipe/tap lane change, jump with gravity, procedural
 * obstacle/coin spawn ahead of player, recycling ground segments,
 * dusk sky/IBL via PocketWebGLPretty, PocketWebGLSfx (jump/coin/lose),
 * visibility pause, localStorage best distance, vibrate on crash.
 * Offline single-player — no online leaderboard.
 * set_meta({ preferredOrientation: 'landscape', themeColor, colorScheme }).
 * HTML order: three → starterAssets → prettyPipeline → sfxAssets → main
 */

var LANES = [-2.2, 0, 2.2]
var STORAGE_KEY = 'sepzok-webgl-runner-bestDist'

function loadBestDist() {
  try {
    var n = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch (e) {
    return 0
  }
}

function saveBestDist(n) {
  try {
    localStorage.setItem(STORAGE_KEY, String(n))
  } catch (e) {
    /* quota — surface in UI if critical */
  }
}

/** Keep 3 lanes; clamp index after swipe / ← → */
function shiftLane(laneIndex, dir) {
  return Math.max(0, Math.min(2, laneIndex + dir))
}

/** Spawn hazard or coin ahead; recycle when behind camera. */
function maybeSpawnChunk(state, createObstacle, createCoin) {
  // state: { nextZ, runZ, ahead }
  while (state.nextZ < state.runZ + state.ahead) {
    if (Math.random() < 0.55) createObstacle((Math.random() * 3) | 0, state.nextZ)
    else createCoin((Math.random() * 3) | 0, state.nextZ)
    state.nextZ += 4.5 + Math.random() * 3.5
  }
}

function hitTestLane(actorLane, actorZ, actorY, item, yMax) {
  return (
    item.lane === actorLane &&
    Math.abs(item.z - actorZ) < (item.half || 0.6) &&
    actorY < (yMax || 1.4)
  )
}

void LANES
void loadBestDist
void saveBestDist
void shiftLane
void maybeSpawnChunk
void hitTestLane
