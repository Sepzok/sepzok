/**
 * Sepzok platform example: playable Three.js game loop (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-game-loop
 *
 * Patterns: virtual joystick + look drag, third-person camera, AABB collide,
 * WebAudio unlock on gesture, visibilitychange pause, localStorage highScore.
 * Prefer workspace lib/three.min.js (+ starterAssets/prettyPipeline for sky/IBL).
 * Visual env: read_platform_example webgl-starter-assets / webgl-scene-full.
 * set_meta({ preferredOrientation: 'landscape' }) via Studio Agent — not iframe lock.
 * Relative ./sfx.mp3 / ./model.glb / ./tex.png invalid in srcdoc.
 */
var STORAGE_KEY = 'pocket.demo-webgl-game.highScore'

function loadHighScore() {
  try {
    var n = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch (e) {
    return 0
  }
}

function saveHighScore(score) {
  try {
    localStorage.setItem(STORAGE_KEY, String(score))
  } catch (e) {
    /* ignore quota */
  }
}

/** Minimal AABB: expand obstacle by player radius, push point out. */
function resolveAABB(px, pz, boxes) {
  for (var i = 0; i < boxes.length; i++) {
    var o = boxes[i]
    if (px < o.minx || px > o.maxx || pz < o.minz || pz > o.maxz) continue
    var dxMin = px - o.minx
    var dxMax = o.maxx - px
    var dzMin = pz - o.minz
    var dzMax = o.maxz - pz
    var m = Math.min(dxMin, dxMax, dzMin, dzMax)
    if (m === dxMin) px = o.minx
    else if (m === dxMax) px = o.maxx
    else if (m === dzMin) pz = o.minz
    else pz = o.maxz
  }
  return { x: px, z: pz }
}

function createAudio() {
  var ctx = null
  var ready = false
  return {
    unlock: function () {
      if (ready) return
      try {
        var AC = window.AudioContext || window.webkitAudioContext
        if (!AC) return
        ctx = new AC()
        if (ctx.state === 'suspended') ctx.resume()
        ready = true
      } catch (e) {
        /* AudioContext blocked — keep silent, do not fake success */
      }
    },
    beep: function (freq, dur) {
      if (!ready || !ctx) return
      var t0 = ctx.currentTime
      var o = ctx.createOscillator()
      var g = ctx.createGain()
      o.frequency.value = freq
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      o.connect(g)
      g.connect(ctx.destination)
      o.start(t0)
      o.stop(t0 + dur + 0.02)
    },
  }
}

/**
 * Wire joystick (left half) + look drag (right half).
 * joy = { x, y } in [-1,1]; look = { yaw, pitch }.
 */
function installTouchControls(root, joy, look) {
  var joyId = null
  var lookId = null
  var ox = 0
  var oy = 0
  var lx = 0
  var ly = 0
  root.addEventListener('pointerdown', function (e) {
    if (e.clientX < window.innerWidth * 0.45 && joyId == null) {
      joyId = e.pointerId
      ox = e.clientX
      oy = e.clientY
    } else if (lookId == null) {
      lookId = e.pointerId
      lx = e.clientX
      ly = e.clientY
    }
  })
  root.addEventListener('pointermove', function (e) {
    if (e.pointerId === joyId) {
      var dx = (e.clientX - ox) / 48
      var dy = (e.clientY - oy) / 48
      var len = Math.hypot(dx, dy) || 1
      var s = Math.min(1, len)
      joy.x = (dx / len) * s
      joy.y = (dy / len) * s
    }
    if (e.pointerId === lookId) {
      look.yaw -= (e.clientX - lx) * 0.0035
      look.pitch = Math.max(
        0.12,
        Math.min(1.15, look.pitch + (e.clientY - ly) * 0.0035),
      )
      lx = e.clientX
      ly = e.clientY
    }
  })
  function up(e) {
    if (e.pointerId === joyId) {
      joyId = null
      joy.x = 0
      joy.y = 0
    }
    if (e.pointerId === lookId) lookId = null
  }
  root.addEventListener('pointerup', up)
  root.addEventListener('pointercancel', up)
}

/** Third-person follow from yaw/pitch; optional ray pull-in via THREE.Raycaster. */
function placeThirdPersonCamera(camera, target, look, dist) {
  var d = dist || 5
  camera.position.set(
    target.x + Math.sin(look.yaw) * Math.cos(look.pitch) * d,
    target.y + Math.sin(look.pitch) * d,
    target.z + Math.cos(look.yaw) * Math.cos(look.pitch) * d,
  )
  camera.lookAt(target.x, target.y, target.z)
}

/**
 * Pause when tab hidden. Resume only on explicit user action (button).
 * Call clock.getDelta() after resume so dt does not spike.
 */
function installVisibilityPause(setPaused) {
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) setPaused(true, 'visibility')
  })
  window.addEventListener('pagehide', function () {
    setPaused(true, 'visibility')
  })
}

// HTML: <script src="./lib/three.min.js"></script><script src="./main.js"></script>
// Studio: set_meta({ preferredOrientation: 'landscape', themeColor: '#041016', colorScheme: 'dark' })
void loadHighScore
void saveHighScore
void resolveAABB
void createAudio
void installTouchControls
void placeThirdPersonCamera
void installVisibilityPause
