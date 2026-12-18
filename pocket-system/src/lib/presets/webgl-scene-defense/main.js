/**
 * 铁格塔防 — Iron Lattice · sepzok-webgl-defense-*
 * Grid build · path creeps · wave clear · Three + pretty + sfx
 */
;(function () {
  var STORAGE_KEY = 'sepzok-webgl-defense-bestWave'
  var COST_BUILD = 25
  var COST_UP = 35
  var root = document.body
  var errEl = document.getElementById('error')

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else root.textContent = msg
  }
  function loadBest() {
    try {
      var n = parseInt(localStorage.getItem(STORAGE_KEY) || '1', 10)
      return Number.isFinite(n) && n > 0 ? n : 1
    } catch (e) {
      return 1
    }
  }
  function saveBest(n) {
    try {
      localStorage.setItem(STORAGE_KEY, String(n))
    } catch (e) {}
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
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.0 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100)
  camera.position.set(0, 18, 14)
  camera.lookAt(0, 0, 0)
  scene.add(new THREE.HemisphereLight(0xb8e8ff, 0x1a3030, 0.5))
  var dir = new THREE.DirectionalLight(0xffffff, 0.95)
  dir.position.set(6, 14, 4)
  dir.castShadow = true
  scene.add(dir)

  var sfx = PocketWebGLSfx.createPlayer()
  var raycaster = new THREE.Raycaster()
  var pointer = new THREE.Vector2()

  // Path cells (x,z) on 1-unit grid; buildable = empty grass not on path
  var PATH = [
    [-5, -4], [-4, -4], [-3, -4], [-2, -4], [-1, -4],
    [-1, -3], [-1, -2], [-1, -1], [-1, 0],
    [0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [2, 3],
    [3, 3], [4, 3], [5, 3],
  ]
  var pathSet = {}
  PATH.forEach(function (p) {
    pathSet[p[0] + ',' + p[1]] = true
  })

  var groundGroup = new THREE.Group()
  scene.add(groundGroup)
  var cellMeshes = {}
  var grassMat = new THREE.MeshStandardMaterial({ color: 0x1f3a36, roughness: 0.9 })
  var pathMat = new THREE.MeshStandardMaterial({ color: 0x2a3338, roughness: 0.75 })
  for (var gz = -5; gz <= 5; gz++) {
    for (var gx = -6; gx <= 6; gx++) {
      var onPath = !!pathSet[gx + ',' + gz]
      var cell = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, 0.95), onPath ? pathMat : grassMat)
      cell.position.set(gx, 0, gz)
      cell.receiveShadow = true
      cell.userData = { gx: gx, gz: gz, onPath: onPath }
      groundGroup.add(cell)
      cellMeshes[gx + ',' + gz] = cell
    }
  }
  var core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.7, 1.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x3ecfba, emissive: 0x0a4038, emissiveIntensity: 0.45, metalness: 0.35 }),
  )
  core.position.set(5, 0.7, 3)
  core.castShadow = true
  scene.add(core)

  var wave = 0
  var lives = 5
  var gold = 80
  var best = loadBest()
  var paused = false
  var alive = true
  var spawning = false
  var toSpawn = 0
  var spawnCd = 0
  var towers = []
  var creeps = []
  var projectiles = []
  var clock = new THREE.Clock()

  function hud() {
    document.getElementById('wave').textContent = '波次 ' + Math.max(1, wave)
    document.getElementById('lives').textContent = '核心 ' + lives
    document.getElementById('gold').textContent = '铁币 ' + gold
    document.getElementById('best').textContent = '最高波 ' + best
  }

  function setPaused(v) {
    paused = v
    document.getElementById('pause').hidden = !v || !alive
    if (!v) clock.getDelta()
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) setPaused(true)
  })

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

  function findTower(gx, gz) {
    for (var i = 0; i < towers.length; i++) {
      if (towers[i].gx === gx && towers[i].gz === gz) return towers[i]
    }
    return null
  }

  function buildOrUpgrade(gx, gz) {
    if (!alive || paused) return
    if (pathSet[gx + ',' + gz]) return
    var t = findTower(gx, gz)
    if (t) {
      if (gold < COST_UP) return
      if (t.level >= 3) return
      gold -= COST_UP
      t.level += 1
      t.range = 2.4 + t.level * 0.35
      t.dps = 14 + t.level * 10
      t.mesh.scale.setScalar(1 + t.level * 0.12)
      t.mesh.material.color.setHex(t.level >= 3 ? 0xffc857 : 0x5ad6c4)
      try { sfx.play('sfx.ui_click') } catch (e) {}
      hud()
      return
    }
    if (gold < COST_BUILD) return
    gold -= COST_BUILD
    var mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 1.1, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x3ecfba, metalness: 0.4, roughness: 0.4 }),
    )
    mesh.position.set(gx, 0.65, gz)
    mesh.castShadow = true
    scene.add(mesh)
    towers.push({ gx: gx, gz: gz, mesh: mesh, level: 1, range: 2.75, dps: 24, cd: 0 })
    try { sfx.play('sfx.ui_click') } catch (e) {}
    hud()
  }

  function spawnCreep() {
    var hp = 40 + wave * 18
    var mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.45 }),
    )
    var start = PATH[0]
    mesh.position.set(start[0], 0.45, start[1])
    scene.add(mesh)
    creeps.push({
      mesh: mesh,
      hp: hp,
      maxHp: hp,
      speed: 1.55 + wave * 0.08,
      pathI: 0,
      alive: true,
    })
  }

  function startWave() {
    if (!alive || paused || spawning || creeps.length) return
    wave += 1
    toSpawn = 5 + wave * 2
    spawnCd = 0
    spawning = true
    hud()
    try { sfx.play('sfx.ui_click') } catch (e) {}
  }

  function leak() {
    lives -= 1
    hud()
    try { sfx.play('sfx.hit') } catch (e) {}
    if (lives <= 0) gameOver()
  }

  function gameOver() {
    alive = false
    spawning = false
    if (wave > best) {
      best = wave
      saveBest(best)
    }
    document.getElementById('end-body').textContent =
      '坚持到第 ' + wave + ' 波 · 最高波 ' + best
    document.getElementById('end').hidden = false
    try { sfx.play('sfx.lose') } catch (e) {}
    try {
      if (window.sepzok && window.sepzok.device && window.sepzok.device.vibrate) {
        window.sepzok.device.vibrate(50)
      }
    } catch (e2) {}
  }

  function resetGame() {
    for (var i = 0; i < creeps.length; i++) scene.remove(creeps[i].mesh)
    for (var j = 0; j < towers.length; j++) scene.remove(towers[j].mesh)
    for (var k = 0; k < projectiles.length; k++) scene.remove(projectiles[k].mesh)
    creeps = []
    towers = []
    projectiles = []
    wave = 0
    lives = 5
    gold = 80
    spawning = false
    toSpawn = 0
    alive = true
    document.getElementById('end').hidden = true
    setPaused(false)
    hud()
  }

  function tickCreep(c, dt) {
    if (!c.alive) return
    var target = PATH[Math.min(c.pathI + 1, PATH.length - 1)]
    var tx = target[0]
    var tz = target[1]
    var dx = tx - c.mesh.position.x
    var dz = tz - c.mesh.position.z
    var dist = Math.hypot(dx, dz)
    if (dist < 0.08) {
      c.pathI += 1
      if (c.pathI >= PATH.length - 1) {
        c.alive = false
        scene.remove(c.mesh)
        leak()
      }
      return
    }
    var step = Math.min(dist, c.speed * dt)
    c.mesh.position.x += (dx / dist) * step
    c.mesh.position.z += (dz / dist) * step
  }

  function fireTower(t, dt) {
    t.cd -= dt
    if (t.cd > 0) return
    var bestC = null
    var bestD = t.range
    for (var i = 0; i < creeps.length; i++) {
      var c = creeps[i]
      if (!c.alive) continue
      var d = Math.hypot(c.mesh.position.x - t.gx, c.mesh.position.z - t.gz)
      if (d < bestD) {
        bestD = d
        bestC = c
      }
    }
    if (!bestC) return
    t.cd = 0.45
    var bolt = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0x9ffff0, emissive: 0x3ecfba, emissiveIntensity: 0.8 }),
    )
    bolt.position.set(t.gx, 1.2, t.gz)
    scene.add(bolt)
    projectiles.push({
      mesh: bolt,
      target: bestC,
      dmg: t.dps * 0.45,
      speed: 10,
    })
  }

  function tick() {
    requestAnimationFrame(tick)
    var dt = Math.min(0.05, clock.getDelta())
    if (alive && !paused) {
      if (spawning) {
        spawnCd -= dt
        if (spawnCd <= 0 && toSpawn > 0) {
          spawnCreep()
          toSpawn -= 1
          spawnCd = Math.max(0.35, 0.85 - wave * 0.03)
        }
        if (toSpawn <= 0) spawning = false
      }
      for (var i = creeps.length - 1; i >= 0; i--) {
        if (!creeps[i].alive) {
          creeps.splice(i, 1)
          continue
        }
        tickCreep(creeps[i], dt)
      }
      for (var ti = 0; ti < towers.length; ti++) fireTower(towers[ti], dt)
      for (var pi = projectiles.length - 1; pi >= 0; pi--) {
        var p = projectiles[pi]
        if (!p.target.alive) {
          scene.remove(p.mesh)
          projectiles.splice(pi, 1)
          continue
        }
        var px = p.target.mesh.position.x - p.mesh.position.x
        var py = 0.45 - p.mesh.position.y
        var pz = p.target.mesh.position.z - p.mesh.position.z
        var pd = Math.hypot(Math.hypot(px, pz), py) || 0.001
        var step = p.speed * dt
        if (pd <= step + 0.15) {
          p.target.hp -= p.dmg
          scene.remove(p.mesh)
          projectiles.splice(pi, 1)
          if (p.target.hp <= 0 && p.target.alive) {
            p.target.alive = false
            scene.remove(p.target.mesh)
            gold += 6 + Math.floor(wave / 2)
            try { sfx.play('sfx.coin') } catch (e) {}
            hud()
          } else {
            try { sfx.play('sfx.hit') } catch (e2) {}
          }
        } else {
          p.mesh.position.x += (px / pd) * step
          p.mesh.position.y += (py / pd) * step
          p.mesh.position.z += (pz / pd) * step
        }
      }
      if (!spawning && !creeps.length && wave > 0) {
        // wave cleared — wait for next
        if (wave > best) {
          best = wave
          saveBest(best)
          hud()
        }
      }
    }
    core.rotation.y += dt * 0.6
    renderer.render(scene, camera)
  }

  function onPointer(e) {
    try { sfx.unlock() } catch (err) {}
    var rect = renderer.domElement.getBoundingClientRect()
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)
    var hits = raycaster.intersectObjects(groundGroup.children, false)
    if (!hits.length) return
    var ud = hits[0].object.userData
    buildOrUpgrade(ud.gx, ud.gz)
  }

  renderer.domElement.addEventListener('pointerdown', onPointer)
  document.getElementById('btn-wave').addEventListener('click', function () {
    try { sfx.unlock() } catch (e) {}
    startWave()
  })
  document.getElementById('btn-pause').addEventListener('click', function () {
    if (!alive) return
    setPaused(!paused)
  })
  document.getElementById('btn-resume').addEventListener('click', function () { setPaused(false) })
  document.getElementById('btn-again').addEventListener('click', function () {
    try { sfx.unlock() } catch (e) {}
    resetGame()
  })

  PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
    preset: 'noon',
    fogNear: 22,
    fogFar: 55,
  })
    .then(function () {
      hud()
      clock.start()
      requestAnimationFrame(tick)
    })
    .catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })
})()
