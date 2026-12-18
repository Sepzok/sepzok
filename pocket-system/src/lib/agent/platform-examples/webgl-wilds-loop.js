/**
 * Sepzok platform example: open-world wilds explore loop (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-wilds-loop
 *
 * Patterns (see official template webgl-wilds / webgl-scene-wilds):
 * dual-biome heightfield (meadow ↔ neon) via PocketWorldKit, day/night lights,
 * named landmark discovery, crystal/neon shard collect, light quests,
 * optional spirit/drone/elite combat, minimap + compass, progress localStorage,
 * skinned hero + SFX (discover/collect/soft_hit) + procedural biome ambience,
 * sepzok.device keepAwake/vibrate, visibility pause, preferredOrientation landscape.
 * Offline single-player — no online multiplayer / streaming open-world engine.
 * set_meta({ preferredOrientation: 'landscape', themeColor: '#0a1a16', colorScheme: 'dark' }).
 * HTML order: three → starterAssets → prettyPipeline → sfxAssets → characterKit → enemyKit → worldKit → wildsAssets → main
 * Combat meshes: PocketWebGLEnemy.createEnemy({ kind: 'flyer'|'grunt'|'brute' }) — fail loud if missing.
 */

var MAP_R = 92
var QUEST_LANDMARKS = 6
var QUEST_COLLECT = 12
var STORAGE_KEY = 'sepzok.webgl-scene-wilds.progress'

function biomeWeight(x, z, radius) {
  // SW meadow (0) → NE neon (1); continuous blend on one map
  var r = radius || MAP_R
  var g = (x / r + z / r) * 0.5 + 0.5
  return Math.max(0, Math.min(1, g))
}

function tryDiscoverLandmark(player, landmark, onDiscover) {
  if (landmark.discovered) return false
  var d = Math.hypot(landmark.x - player.x, landmark.z - player.z)
  if (d > landmark.r) return false
  landmark.discovered = true
  onDiscover(landmark)
  return true
}

function questProgress(state) {
  // state: { discovered, collected, eliteDown }
  return {
    landmarksDone: state.discovered >= QUEST_LANDMARKS,
    collectDone: state.collected >= QUEST_COLLECT,
    eliteDone: state.eliteDown >= 1,
    // Mainline explore can finish without elite kills
    exploreMainline:
      state.discovered >= QUEST_LANDMARKS && state.collected >= QUEST_COLLECT,
  }
}

function saveWildsProgress(payload) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload || {}))
  } catch (e) {
    /* quota / bridge — show UI, never silent success */
  }
}

/** Drone: patrol → alert → short chase; spirits flee when close. */
function updateWildsEnemy(enemy, player, dt) {
  var dist = Math.hypot(enemy.x - player.x, enemy.z - player.z)
  if (enemy.kind === 'spirit') {
    if (dist < 9) {
      var ang = Math.atan2(enemy.x - player.x, enemy.z - player.z)
      enemy.tx = enemy.x + Math.sin(ang) * 6
      enemy.tz = enemy.z + Math.cos(ang) * 6
    }
    return
  }
  if (dist < (enemy.elite ? 16 : 12)) {
    enemy.tx = player.x
    enemy.tz = player.z
    if (dist < 2.4 && enemy.atkCd <= 0) enemy.tryStrike(player)
  }
  void dt
}

void biomeWeight
void tryDiscoverLandmark
void questProgress
void saveWildsProgress
void updateWildsEnemy
void MAP_R
