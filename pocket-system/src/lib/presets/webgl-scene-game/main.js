;(function () {
  var STORAGE_KEY = 'sepzok-webgl-game-highScore'
  var ROUND_SEC = 45
  var ARENA_R = 9
  var PLAYER_R = 0.38
  var MOVE_SPEED = 5.2
  var LOOK_SENS = 0.0035

  var root = document.body
  var errEl = document.getElementById('error')
  var scoreEl = document.getElementById('score')
  var timerEl = document.getElementById('timer')
  var bestEl = document.getElementById('best')
  var hintEl = document.getElementById('hint')
  var joyKnob = document.getElementById('joy-knob')
  var pauseEl = document.getElementById('pause')
  var endEl = document.getElementById('end')
  var endBody = document.getElementById('end-body')
  var btnResume = document.getElementById('btn-resume')
  var btnAgain = document.getElementById('btn-again')

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else {
      root.textContent = msg
    }
  }

  if (typeof THREE === 'undefined') {
    fail(
      'Three.js 未加载：index.html 须按序引入 lib/three.min.js → starterAssets → prettyPipeline → main.js',
    )
    return
  }
  if (typeof PocketWebGLPretty === 'undefined') {
    fail('PocketWebGLPretty 未加载（需 lib/prettyPipeline.js）')
    return
  }
  if (typeof PocketWebGLAssets === 'undefined') {
    fail('PocketWebGLAssets 未加载（需 lib/starterAssets.js）')
    return
  }
  if (typeof PocketWebGLCharacter === 'undefined') {
    fail('PocketWebGLCharacter 未加载（需 lib/characterKit.js）')
    return
  }
  if (typeof PocketWebGLSfx === 'undefined') {
    fail('PocketWebGLSfx 未加载（需 lib/sfxAssets.js）')
    return
  }

  function stageSize() {
    return {
      w: Math.max(window.innerWidth || 0, root.clientWidth || 0, 2),
      h: Math.max(window.innerHeight || 0, root.clientHeight || 0, 2),
    }
  }

  function loadBest() {
    try {
      var n = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10)
      return Number.isFinite(n) && n > 0 ? n : 0
    } catch (e) {
      return 0
    }
  }

  function saveBest(score) {
    try {
      localStorage.setItem(STORAGE_KEY, String(score))
    } catch (e) {
      /* quota / private mode — ignore */
    }
  }

  // —— WAV SFX pack (PocketWebGLSfx; unlock on first gesture) ——
  var sfxPlayer = PocketWebGLSfx.createPlayer()
  var stepAcc = 0

  function ensureAudio() {
    sfxPlayer.unlock()
  }

  function sfxPickup() {
    sfxPlayer.play('sfx.pickup')
    // Wave4: prove new sfx id is live (not dead code)
    try {
      sfxPlayer.play('sfx.ui_confirm', 0.35)
    } catch (e) {
      /* ignore if pack older */
    }
  }

  function sfxEnd() {
    sfxPlayer.play(score > 0 ? 'sfx.win' : 'sfx.lose')
  }

  function haptic() {
    try {
      if (navigator.vibrate) navigator.vibrate(12)
    } catch (e) {
      /* no vibrate */
    }
  }

  // —— Input ——
  var joy = { x: 0, y: 0, active: false, id: null }
  var keys = Object.create(null)
  var look = { yaw: 0.35, pitch: 0.32 }
  var lookDrag = { active: false, id: null, lx: 0, ly: 0 }

  function setJoyUI(x, y) {
    if (!joyKnob) return
    joyKnob.style.transform =
      'translate(' + (x * 28).toFixed(1) + 'px,' + (y * 28).toFixed(1) + 'px)'
  }

  function pointerInLeftHalf(clientX) {
    return clientX < window.innerWidth * 0.45
  }

  function onPointerDown(e) {
    ensureAudio()
    if (ended || (paused && e.target && e.target.closest && e.target.closest('.overlay'))) {
      return
    }
    var id = e.pointerId
    if (pointerInLeftHalf(e.clientX) && !joy.active) {
      joy.active = true
      joy.id = id
      joy.ox = e.clientX
      joy.oy = e.clientY
      try {
        root.setPointerCapture(id)
      } catch (err) {}
    } else if (!lookDrag.active) {
      lookDrag.active = true
      lookDrag.id = id
      lookDrag.lx = e.clientX
      lookDrag.ly = e.clientY
      try {
        root.setPointerCapture(id)
      } catch (err) {}
    }
  }

  function onPointerMove(e) {
    if (joy.active && e.pointerId === joy.id) {
      var dx = (e.clientX - joy.ox) / 48
      var dy = (e.clientY - joy.oy) / 48
      var len = Math.hypot(dx, dy) || 1
      var scale = Math.min(1, len)
      joy.x = (dx / len) * scale
      joy.y = (dy / len) * scale
      setJoyUI(joy.x, joy.y)
    }
    if (lookDrag.active && e.pointerId === lookDrag.id) {
      look.yaw -= (e.clientX - lookDrag.lx) * LOOK_SENS
      look.pitch += (e.clientY - lookDrag.ly) * LOOK_SENS
      look.pitch = Math.max(0.12, Math.min(1.15, look.pitch))
      lookDrag.lx = e.clientX
      lookDrag.ly = e.clientY
    }
  }

  function onPointerUp(e) {
    if (joy.active && e.pointerId === joy.id) {
      joy.active = false
      joy.id = null
      joy.x = 0
      joy.y = 0
      setJoyUI(0, 0)
    }
    if (lookDrag.active && e.pointerId === lookDrag.id) {
      lookDrag.active = false
      lookDrag.id = null
    }
  }

  window.addEventListener('keydown', function (e) {
    keys[e.code] = true
    ensureAudio()
  })
  window.addEventListener('keyup', function (e) {
    keys[e.code] = false
  })
  root.addEventListener('pointerdown', onPointerDown)
  root.addEventListener('pointermove', onPointerMove)
  root.addEventListener('pointerup', onPointerUp)
  root.addEventListener('pointercancel', onPointerUp)

  function moveAxes() {
    var x = joy.x
    var y = joy.y
    if (keys.KeyA || keys.ArrowLeft) x -= 1
    if (keys.KeyD || keys.ArrowRight) x += 1
    if (keys.KeyW || keys.ArrowUp) y -= 1
    if (keys.KeyS || keys.ArrowDown) y += 1
    var len = Math.hypot(x, y)
    if (len > 1) {
      x /= len
      y /= len
    }
    return { x: x, y: y }
  }

  // —— Renderer / scene ——
  var canvasHost = document.createElement('div')
  canvasHost.className = 'canvas-host'
  root.appendChild(canvasHost)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  } catch (e) {
    fail(
      'WebGL 初始化失败：' +
        (e && e.message ? e.message : String(e)) +
        '。请确认浏览器允许 WebGL。',
    )
    return
  }
  if (!renderer.getContext()) {
    fail('WebGL 上下文不可用')
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.0 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(48, 1, 0.1, 80)

  scene.add(new THREE.HemisphereLight(0x8fd4c8, 0x0a1a22, 0.4))
  var key = new THREE.DirectionalLight(0xffe6b0, 0.95)
  key.position.set(6, 12, 4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.near = 1
  key.shadow.camera.far = 30
  key.shadow.camera.left = -12
  key.shadow.camera.right = 12
  key.shadow.camera.top = 12
  key.shadow.camera.bottom = -12
  scene.add(key)
  var rim = new THREE.PointLight(0x3ad1b0, 0.55, 18)
  rim.position.set(-3, 3.5, 2)
  scene.add(rim)

  var ground = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_R + 0.4, 64),
    new THREE.MeshStandardMaterial({
      color: 0x0a1c24,
      roughness: 0.92,
      metalness: 0.08,
    }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  /** Static AABB obstacles: { minx, maxx, minz, maxz } */
  var obstacles = []
  var pillarMeshes = []

  function addPillar(x, z, r, h) {
    var mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 1.1, h, 8),
      new THREE.MeshStandardMaterial({
        color: 0x1a343c,
        roughness: 0.7,
        metalness: 0.15,
      }),
    )
    mesh.position.set(x, h / 2, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    scene.add(mesh)
    pillarMeshes.push(mesh)
    obstacles.push({
      minx: x - r - PLAYER_R,
      maxx: x + r + PLAYER_R,
      minz: z - r - PLAYER_R,
      maxz: z + r + PLAYER_R,
    })
  }

  addPillar(-3.2, -2.4, 0.55, 2.2)
  addPillar(3.6, -1.2, 0.48, 1.8)
  addPillar(-1.1, 3.5, 0.62, 2.4)
  addPillar(2.4, 2.8, 0.42, 1.6)
  addPillar(0.2, -4.2, 0.5, 2.0)

  PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
    preset: 'court',
    fogExp2: true,
    fogDensity: 0.038,
  })
    .then(function () {
      return Promise.all([
        PocketWebGLPretty.loadPbrMaps({
          albedo: 'ground.arena.albedo',
          roughness: 'ground.arena.roughness',
          repeat: 8,
        }),
        PocketWebGLPretty.loadPbrMaps({
          albedo: 'mat.wood.albedo',
          roughness: 'mat.wood.roughness',
          normal: 'mat.wood.normal',
          repeat: 2,
        }),
      ])
    })
    .then(function (pack) {
      var maps = pack[0]
      var wood = pack[1]
      ground.material.map = maps.map
      ground.material.roughnessMap = maps.roughnessMap
      ground.material.color.set(0xffffff)
      ground.material.envMapIntensity = 0.35
      ground.material.needsUpdate = true
      for (var i = 0; i < pillarMeshes.length; i++) {
        var mat = pillarMeshes[i].material
        mat.map = wood.map
        mat.roughnessMap = wood.roughnessMap
        mat.normalMap = wood.normalMap
        mat.color.set(0xffffff)
        mat.roughness = 0.75
        mat.metalness = 0.08
        mat.envMapIntensity = 0.4
        mat.needsUpdate = true
      }
    })
    .catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })

  var ring = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA_R, 0.12, 8, 96),
    new THREE.MeshStandardMaterial({
      color: 0x2a6b62,
      roughness: 0.55,
      metalness: 0.35,
      emissive: 0x0a2e28,
      emissiveIntensity: 0.4,
    }),
  )
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.06
  scene.add(ring)

  // Decorative low pavilion roof (visual only)
  var roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.4, 0.7, 6),
    new THREE.MeshStandardMaterial({
      color: 0x0e2830,
      roughness: 0.45,
      metalness: 0.4,
      emissive: 0x123840,
      emissiveIntensity: 0.25,
    }),
  )
  roof.position.set(-3.2, 2.55, -2.4)
  scene.add(roof)

  // Player: skinned hero from characterKit
  var hero = PocketWebGLCharacter.createHero({
    color: 0xd8efe8,
    accent: 0xf0b429,
    look: 'adventurer',
    variant: 'default',
  })
  var player = hero.root
  player.position.set(0, 0, 4.5)
  scene.add(player)

  var crystals = []
  function spawnCrystals(n) {
    for (var i = 0; i < crystals.length; i++) scene.remove(crystals[i].mesh)
    crystals = []
    for (var k = 0; k < n; k++) {
      var ang = (k / n) * Math.PI * 2 + Math.random() * 0.4
      var rad = 2.2 + Math.random() * (ARENA_R - 3.2)
      var cx = Math.cos(ang) * rad
      var cz = Math.sin(ang) * rad
      // Avoid pillars roughly
      var blocked = false
      for (var o = 0; o < obstacles.length; o++) {
        var ob = obstacles[o]
        if (cx > ob.minx && cx < ob.maxx && cz > ob.minz && cz < ob.maxz) {
          blocked = true
          break
        }
      }
      if (blocked) {
        cx = Math.cos(ang + 0.5) * (rad * 0.7)
        cz = Math.sin(ang + 0.5) * (rad * 0.7)
      }
      var mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({
          color: 0xf0b429,
          roughness: 0.18,
          metalness: 0.65,
          emissive: 0xf0b429,
          emissiveIntensity: 0.55,
        }),
      )
      mesh.position.set(cx, 0.55, cz)
      mesh.castShadow = true
      scene.add(mesh)
      crystals.push({ mesh: mesh, alive: true, phase: Math.random() * Math.PI * 2 })
    }
  }

  // —— Collision helpers (AABB vs point with radius already baked into obstacles) ——
  function resolveAABB(px, pz) {
    var slowed = false
    for (var i = 0; i < obstacles.length; i++) {
      var o = obstacles[i]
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
      slowed = true
    }
    var dist = Math.hypot(px, pz)
    if (dist > ARENA_R - PLAYER_R) {
      var s = (ARENA_R - PLAYER_R) / dist
      px *= s
      pz *= s
    }
    return { x: px, z: pz, slowed: slowed }
  }

  // —— Camera ——
  var camDist = 5.2
  var raycaster = new THREE.Raycaster()
  var camObstacles = []
  scene.traverse(function (obj) {
    if (obj.isMesh && obj !== ground && obj !== ring) camObstacles.push(obj)
  })

  function updateCamera() {
    var target = new THREE.Vector3(
      player.position.x,
      player.position.y + 1.05,
      player.position.z,
    )
    var offset = new THREE.Vector3(
      Math.sin(look.yaw) * Math.cos(look.pitch) * camDist,
      Math.sin(look.pitch) * camDist,
      Math.cos(look.yaw) * Math.cos(look.pitch) * camDist,
    )
    var desired = target.clone().add(offset)
    // Pull-in if something blocks camera
    var dir = desired.clone().sub(target).normalize()
    raycaster.set(target, dir)
    var hits = raycaster.intersectObjects(camObstacles, false)
    var dist = camDist
    if (hits.length && hits[0].distance < camDist - 0.35) {
      dist = Math.max(1.6, hits[0].distance - 0.35)
    }
    camera.position.set(
      target.x + Math.sin(look.yaw) * Math.cos(look.pitch) * dist,
      target.y + Math.sin(look.pitch) * dist,
      target.z + Math.cos(look.yaw) * Math.cos(look.pitch) * dist,
    )
    camera.lookAt(target)
  }

  // —— Game state ——
  var score = 0
  var best = loadBest()
  var timeLeft = ROUND_SEC
  var paused = false
  var ended = false
  var pauseReason = 'manual'
  var clock = new THREE.Clock()
  var pickupPulse = 0

  function formatTime(s) {
    var sec = Math.max(0, Math.ceil(s))
    var m = Math.floor(sec / 60)
    var r = sec % 60
    return m + ':' + (r < 10 ? '0' : '') + r
  }

  function refreshHud() {
    if (scoreEl) scoreEl.textContent = '晶石 ' + score
    if (timerEl) timerEl.textContent = formatTime(timeLeft)
    if (bestEl) bestEl.textContent = '最高 ' + best
  }

  function setPaused(on, reason) {
    if (ended) return
    paused = on
    pauseReason = reason || 'manual'
    if (pauseEl) {
      pauseEl.hidden = !on
      var title = document.getElementById('pause-title')
      var body = document.getElementById('pause-body')
      if (title) title.textContent = '已暂停'
      if (body) {
        body.textContent =
          pauseReason === 'visibility'
            ? '已切到后台 — 点继续恢复'
            : '点继续恢复收集'
      }
    }
    if (on) clock.getDelta()
  }

  function endRound() {
    ended = true
    paused = true
    sfxEnd()
    if (score > best) {
      best = score
      saveBest(best)
    }
    refreshHud()
    if (endBody) endBody.textContent = '收集 ' + score + ' · 最高 ' + best
    if (endEl) endEl.hidden = false
    if (pauseEl) pauseEl.hidden = true
  }

  function startRound() {
    score = 0
    timeLeft = ROUND_SEC
    ended = false
    paused = false
    player.position.set(0, 0, 4.5)
    look.yaw = 0.35
    look.pitch = 0.32
    spawnCrystals(10)
    // refresh cam obstacle list after crystals
    camObstacles = []
    scene.traverse(function (obj) {
      if (obj.isMesh && obj !== ground && obj !== ring) camObstacles.push(obj)
    })
    if (endEl) endEl.hidden = true
    if (pauseEl) pauseEl.hidden = true
    refreshHud()
    clock.getDelta()
  }

  if (btnResume) {
    btnResume.addEventListener('click', function (e) {
      e.stopPropagation()
      ensureAudio()
      setPaused(false)
    })
  }
  if (btnAgain) {
    btnAgain.addEventListener('click', function (e) {
      e.stopPropagation()
      ensureAudio()
      startRound()
    })
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) setPaused(true, 'visibility')
  })
  window.addEventListener('pagehide', function () {
    setPaused(true, 'visibility')
  })

  function resize() {
    var size = stageSize()
    camera.aspect = size.w / size.h
    camera.updateProjectionMatrix()
    renderer.setSize(size.w, size.h, true)
  }
  resize()
  window.addEventListener('resize', resize)
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(root)
  }

  best = loadBest()
  startRound()

  function tick() {
    var dt = Math.min(0.05, clock.getDelta())
    if (!paused && !ended) {
      timeLeft -= dt
      if (timeLeft <= 0) {
        timeLeft = 0
        endRound()
      }

      var axes = moveAxes()
      var speed = MOVE_SPEED
      // Face camera yaw for movement
      var sin = Math.sin(look.yaw)
      var cos = Math.cos(look.yaw)
      var mx = axes.x * cos + axes.y * sin
      var mz = -axes.x * sin + axes.y * cos
      var nx = player.position.x + mx * speed * dt
      var nz = player.position.z + mz * speed * dt
      var resolved = resolveAABB(nx, nz)
      if (resolved.slowed) {
        // bump friction when sliding pillars
        player.position.x += (resolved.x - player.position.x) * 0.85
        player.position.z += (resolved.z - player.position.z) * 0.85
      } else {
        player.position.x = resolved.x
        player.position.z = resolved.z
      }

      var moving = Math.hypot(axes.x, axes.y) > 0.05
      if (moving && typeof hero.setClip === 'function') {
        // Wave4: live call to new clip (run) when sprinting via joy magnitude
        var sprint = Math.hypot(joy.x, joy.y) > 0.85
        if (sprint) hero.setClip('run')
        else hero.setMoving(true)
      } else {
        hero.setMoving(moving)
      }
      hero.update(dt)
      if (moving) {
        player.rotation.y = Math.atan2(mx, mz)
        stepAcc += dt
        if (stepAcc >= 0.38) {
          stepAcc = 0
          sfxPlayer.play('sfx.step', 0.4)
        }
      } else {
        stepAcc = 0
      }

      if (pickupPulse > 0) pickupPulse -= dt

      for (var i = 0; i < crystals.length; i++) {
        var c = crystals[i]
        if (!c.alive) continue
        c.phase += dt * 2.2
        c.mesh.rotation.y += dt * 1.6
        c.mesh.position.y = 0.55 + Math.sin(c.phase) * 0.12
        var dx = c.mesh.position.x - player.position.x
        var dz = c.mesh.position.z - player.position.z
        if (dx * dx + dz * dz < 0.55 * 0.55) {
          c.alive = false
          scene.remove(c.mesh)
          score += 1
          pickupPulse = 0.22
          sfxPickup()
          haptic()
          refreshHud()
        }
      }

      // Win early if cleared
      var left = 0
      for (var j = 0; j < crystals.length; j++) if (crystals[j].alive) left++
      if (left === 0 && !ended) {
        score += 3
        refreshHud()
        endRound()
      }
    }

    if (paused || ended) {
      hero.update(dt)
    }
    updateCamera()
    if (!ended) refreshHud()
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()
