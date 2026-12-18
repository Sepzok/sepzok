/**
 * 日光轨道 — Solar Rail endless runner · sepzok-webgl-runner-*
 * Lanes + jump + procedural obstacles/coins · Three + pretty + sfx
 */
;(function () {
  var STORAGE_KEY = 'sepzok-webgl-runner-bestDist'
  var LANES = [-2.2, 0, 2.2]
  var root = document.body
  var errEl = document.getElementById('error')
  var distEl = document.getElementById('dist')
  var coinsEl = document.getElementById('coins')
  var bestEl = document.getElementById('best')
  var endEl = document.getElementById('end')
  var endBody = document.getElementById('end-body')
  var pauseEl = document.getElementById('pause')

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else root.textContent = msg
  }

  function loadBest() {
    try {
      var n = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10)
      return Number.isFinite(n) && n > 0 ? n : 0
    } catch (e) {
      return 0
    }
  }
  function saveBest(n) {
    try {
      localStorage.setItem(STORAGE_KEY, String(n))
    } catch (e) {
      /* show via toast path — keep silent for score only */
    }
  }

  if (typeof THREE === 'undefined') {
    fail('Three.js 未加载（内联 lib/three.min.js 缺失或顺序错误）')
    return
  }
  if (typeof PocketWebGLPretty === 'undefined' || typeof PocketWebGLAssets === 'undefined') {
    fail('缺少 PocketWebGLPretty / PocketWebGLAssets')
    return
  }
  if (typeof PocketWebGLSfx === 'undefined') {
    fail('缺少 PocketWebGLSfx（sfxAssets.js）')
    return
  }

  var canvasHost = document.createElement('div')
  canvasHost.className = 'canvas-host'
  root.appendChild(canvasHost)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  } catch (e) {
    fail('WebGL 初始化失败：' + (e && e.message ? e.message : String(e)))
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.1 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(52, 1, 0.1, 120)
  scene.add(new THREE.HemisphereLight(0xffe0b0, 0x3a2010, 0.45))
  var dir = new THREE.DirectionalLight(0xffd090, 1.05)
  dir.position.set(4, 10, 2)
  dir.castShadow = true
  scene.add(dir)

  var sfx = PocketWebGLSfx.createPlayer()
  var best = loadBest()
  bestEl.textContent = '最高 ' + best

  var lane = 1
  var targetX = LANES[lane]
  var playerY = 0.55
  var vy = 0
  var onGround = true
  var runZ = 0
  var speed = 10
  var coins = 0
  var alive = true
  var paused = false
  var clock = new THREE.Clock()
  var obstacles = []
  var pickups = []
  var segments = []
  var spawnAhead = 40
  var nextSpawnZ = 18

  var player = new THREE.Group()
  var body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.38, 1.05, 10),
    new THREE.MeshStandardMaterial({ color: 0xffb14a, roughness: 0.35, metalness: 0.2 }),
  )
  body.castShadow = true
  body.position.y = 0.55
  player.add(body)
  scene.add(player)

  var groundMat = new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.92 })
  function addSegment(z0) {
    var g = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.35, 16), groundMat)
    g.position.set(0, -0.2, z0)
    g.receiveShadow = true
    scene.add(g)
    var railL = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.35, 16),
      new THREE.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0x662200, emissiveIntensity: 0.35 }),
    )
    railL.position.set(-3.6, 0.1, z0)
    scene.add(railL)
    var railR = railL.clone()
    railR.position.x = 3.6
    scene.add(railR)
    segments.push({ meshes: [g, railL, railR], z: z0 })
  }

  function spawnChunk(z) {
    var kind = Math.random()
    if (kind < 0.55) {
      var laneI = (Math.random() * 3) | 0
      var box = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 1.1 + Math.random() * 0.6, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x6b3a28, roughness: 0.7 }),
      )
      box.position.set(LANES[laneI], 0.7, z)
      box.castShadow = true
      scene.add(box)
      obstacles.push({ mesh: box, lane: laneI, z: z, half: 0.55 })
    } else {
      var cLane = (Math.random() * 3) | 0
      var coin = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xaa6600, emissiveIntensity: 0.5, metalness: 0.4 }),
      )
      coin.position.set(LANES[cLane], 1.1, z)
      scene.add(coin)
      pickups.push({ mesh: coin, lane: cLane, z: z, taken: false })
    }
  }

  function resize() {
    var w = Math.max(window.innerWidth || 0, root.clientWidth || 0, 2)
    var h = Math.max(window.innerHeight || 0, root.clientHeight || 0, 2)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, true)
  }
  resize()
  window.addEventListener('resize', resize)
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(root)
  }

  function setPaused(v) {
    paused = v
    pauseEl.hidden = !v || !alive
    if (!v) clock.getDelta()
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) setPaused(true)
  })

  function jump() {
    if (!alive || paused || !onGround) return
    vy = 7.2
    onGround = false
    try { sfx.play('sfx.jump') } catch (e) { /* missing clip ok */ }
  }

  function shift(dir) {
    if (!alive || paused) return
    lane = Math.max(0, Math.min(2, lane + dir))
    targetX = LANES[lane]
  }

  function resetRun() {
    for (var i = 0; i < obstacles.length; i++) scene.remove(obstacles[i].mesh)
    for (var j = 0; j < pickups.length; j++) scene.remove(pickups[j].mesh)
    for (var k = 0; k < segments.length; k++) {
      segments[k].meshes.forEach(function (m) { scene.remove(m) })
    }
    obstacles = []
    pickups = []
    segments = []
    runZ = 0
    speed = 10
    coins = 0
    lane = 1
    targetX = 0
    playerY = 0.55
    vy = 0
    onGround = true
    alive = true
    nextSpawnZ = 18
    spawnAhead = 40
    for (var s = -8; s <= 40; s += 16) addSegment(s)
    endEl.hidden = true
    setPaused(false)
    coinsEl.textContent = '晶币 0'
    distEl.textContent = '距离 0'
  }

  function gameOver() {
    alive = false
    var d = Math.floor(runZ)
    if (d > best) {
      best = d
      saveBest(best)
      bestEl.textContent = '最高 ' + best
    }
    endBody.textContent = '距离 ' + d + ' · 晶币 ' + coins + ' · 最高 ' + best
    endEl.hidden = false
    try { sfx.play('sfx.lose') } catch (e) {}
    try {
      if (window.sepzok && window.sepzok.device && window.sepzok.device.vibrate) {
        window.sepzok.device.vibrate(40)
      }
    } catch (e2) {}
  }

  function tick() {
    requestAnimationFrame(tick)
    var dt = Math.min(0.05, clock.getDelta())
    if (!alive || paused) {
      renderer.render(scene, camera)
      return
    }
    speed = Math.min(22, 10 + runZ * 0.035)
    runZ += speed * dt
    player.position.x += (targetX - player.position.x) * Math.min(1, dt * 12)
    if (!onGround) {
      vy -= 22 * dt
      playerY += vy * dt
      if (playerY <= 0.55) {
        playerY = 0.55
        vy = 0
        onGround = true
      }
    }
    player.position.y = playerY
    player.position.z = runZ
    body.rotation.x = -runZ * 0.35

    while (nextSpawnZ < runZ + spawnAhead) {
      spawnChunk(nextSpawnZ)
      nextSpawnZ += 4.5 + Math.random() * 3.5
    }
    while (segments.length && segments[0].z < runZ - 24) {
      var old = segments.shift()
      old.meshes.forEach(function (m) { scene.remove(m) })
      addSegment((segments.length ? segments[segments.length - 1].z : runZ) + 16)
    }

    for (var oi = obstacles.length - 1; oi >= 0; oi--) {
      var o = obstacles[oi]
      if (o.z < runZ - 8) {
        scene.remove(o.mesh)
        obstacles.splice(oi, 1)
        continue
      }
      if (o.lane === lane && Math.abs(o.z - runZ) < o.half + 0.35 && playerY < 1.35) {
        gameOver()
        break
      }
    }
    for (var pi = pickups.length - 1; pi >= 0; pi--) {
      var p = pickups[pi]
      p.mesh.rotation.y += dt * 3
      if (p.taken || p.z < runZ - 8) {
        if (!p.taken) scene.remove(p.mesh)
        pickups.splice(pi, 1)
        continue
      }
      if (p.lane === lane && Math.abs(p.z - runZ) < 0.7 && playerY < 1.6) {
        p.taken = true
        scene.remove(p.mesh)
        pickups.splice(pi, 1)
        coins += 1
        coinsEl.textContent = '晶币 ' + coins
        try { sfx.play('sfx.coin') } catch (e) {}
      }
    }

    distEl.textContent = '距离 ' + Math.floor(runZ)
    camera.position.set(player.position.x * 0.35, 4.2, runZ - 8.5)
    camera.lookAt(player.position.x, 1.2, runZ + 6)
    renderer.render(scene, camera)
  }

  var touch0 = null
  root.addEventListener('pointerdown', function (e) {
    try { sfx.unlock() } catch (err) {}
    touch0 = { x: e.clientX, y: e.clientY }
  })
  root.addEventListener('pointerup', function (e) {
    if (!touch0) return
    var dx = e.clientX - touch0.x
    var dy = e.clientY - touch0.y
    touch0 = null
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) {
      if (e.clientX < window.innerWidth * 0.5) shift(-1)
      else shift(1)
      return
    }
    if (Math.abs(dy) > Math.abs(dx) && dy < -28) jump()
    else if (dx > 28) shift(1)
    else if (dx < -28) shift(-1)
  })
  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a') shift(-1)
    if (e.key === 'ArrowRight' || e.key === 'd') shift(1)
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') {
      e.preventDefault()
      jump()
    }
  })
  document.getElementById('btn-resume').addEventListener('click', function () { setPaused(false) })
  document.getElementById('btn-again').addEventListener('click', function () {
    try { sfx.unlock() } catch (e) {}
    resetRun()
  })

  PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
    preset: 'dusk',
    fogNear: 18,
    fogFar: 70,
  })
    .then(function () {
      resetRun()
      clock.start()
      requestAnimationFrame(tick)
    })
    .catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })
})()
