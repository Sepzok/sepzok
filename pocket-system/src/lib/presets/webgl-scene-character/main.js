;(function () {
  var root = document.body
  var errEl = document.getElementById('error')
  var hud = document.getElementById('hud')
  var btnIdle = document.getElementById('btn-idle')
  var btnWalk = document.getElementById('btn-walk')
  var btnLook = document.getElementById('btn-look')
  var btnPickup = document.getElementById('btn-sfx-pickup')
  var btnStep = document.getElementById('btn-sfx-step')
  var btnWin = document.getElementById('btn-sfx-win')

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else {
      root.textContent = msg
    }
  }

  if (typeof THREE === 'undefined') {
    fail('Three.js 未加载')
    return
  }
  if (typeof PocketWebGLPretty === 'undefined' || typeof PocketWebGLAssets === 'undefined') {
    fail('缺少 prettyPipeline / starterAssets')
    return
  }
  if (typeof PocketWebGLCharacter === 'undefined') {
    fail('缺少 characterKit.js（PocketWebGLCharacter）')
    return
  }
  if (typeof PocketWebGLSfx === 'undefined') {
    fail('缺少 sfxAssets.js（PocketWebGLSfx）')
    return
  }

  var canvasHost = document.createElement('div')
  canvasHost.className = 'canvas-host'
  root.insertBefore(canvasHost, root.firstChild)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  } catch (e) {
    fail('WebGL 失败：' + (e && e.message ? e.message : String(e)))
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.05 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(45, 1, 0.1, 80)
  camera.position.set(2.8, 1.8, 3.6)
  camera.lookAt(0, 1.0, 0)

  scene.add(new THREE.HemisphereLight(0xbdd4ff, 0x223344, 0.45))
  var key = new THREE.DirectionalLight(0xfff2e0, 1.0)
  key.position.set(4, 7, 3)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  scene.add(key)

  var looks = (PocketWebGLCharacter.looks || [
    'adventurer',
    'scout',
    'mage',
    'tank',
    'runner',
  ]).slice()
  var lookI = 0
  var walking = false
  var hero = null

  function rebuildHero() {
    var wasWalking = walking
    if (hero) scene.remove(hero.root)
    hero = PocketWebGLCharacter.createHero({
      color: 0xd8efe8,
      accent: 0xf0b429,
      look: looks[lookI],
      variant: 'default',
    })
    scene.add(hero.root)
    hero.setMoving(!!wasWalking)
  }
  rebuildHero()

  var sfx = PocketWebGLSfx.createPlayer()
  var stepAcc = 0
  var clock = new THREE.Clock()
  var camAngle = 0.4

  function setMode(walk) {
    walking = !!walk
    hero.setMoving(walking)
    if (btnIdle) btnIdle.setAttribute('aria-pressed', walking ? 'false' : 'true')
    if (btnWalk) btnWalk.setAttribute('aria-pressed', walking ? 'true' : 'false')
    if (hud) {
      hud.textContent = walking
        ? '行走 · look=' + looks[lookI] + ' · sfx.step'
        : '待机 · look=' + looks[lookI] + ' · 点「造型」切换'
    }
  }

  function unlock() {
    sfx.unlock()
  }

  if (btnIdle) {
    btnIdle.addEventListener('click', function () {
      unlock()
      setMode(false)
      sfx.play('sfx.ui_click', 0.5)
    })
  }
  if (btnWalk) {
    btnWalk.addEventListener('click', function () {
      unlock()
      setMode(true)
      sfx.play('sfx.ui_click', 0.5)
    })
  }
  if (btnLook) {
    btnLook.addEventListener('click', function () {
      unlock()
      lookI = (lookI + 1) % looks.length
      rebuildHero()
      setMode(walking)
      sfx.play('sfx.ui_click', 0.5)
    })
  }
  if (btnPickup) {
    btnPickup.addEventListener('click', function () {
      unlock()
      sfx.play('sfx.pickup')
    })
  }
  if (btnStep) {
    btnStep.addEventListener('click', function () {
      unlock()
      sfx.play('sfx.step')
    })
  }
  if (btnWin) {
    btnWin.addEventListener('click', function () {
      unlock()
      sfx.play('sfx.win')
    })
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

  Promise.all([
    PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
      preset: 'noon',
      fogNear: 10,
      fogFar: 28,
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'ground.grass.albedo',
      roughness: 'ground.grass.roughness',
      normal: 'ground.grass.normal',
      repeat: 5,
    }),
  ])
    .then(function (pack) {
      var groundMaps = pack[1]
      var ground = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 16),
        new THREE.MeshStandardMaterial({
          map: groundMaps.map,
          roughnessMap: groundMaps.roughnessMap,
          normalMap: groundMaps.normalMap,
          roughness: 0.9,
          metalness: 0.05,
        }),
      )
      ground.rotation.x = -Math.PI / 2
      ground.receiveShadow = true
      scene.add(ground)
    })
    .catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })

  function tick() {
    var dt = Math.min(0.05, clock.getDelta())
    hero.update(dt)
    if (walking) {
      stepAcc += dt
      if (stepAcc >= 0.4) {
        stepAcc = 0
        if (sfx.ready()) sfx.play('sfx.step', 0.45)
      }
      camAngle += dt * 0.35
    }
    var r = 3.8
    camera.position.set(
      Math.sin(camAngle) * r,
      1.85,
      Math.cos(camAngle) * r,
    )
    camera.lookAt(0, 1.0, 0)
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()
