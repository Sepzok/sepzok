;(function () {
  var root = document.body
  var errEl = document.getElementById('error')
  var hud = document.getElementById('hud')

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else {
      root.textContent = msg
    }
  }

  function stageSize() {
    var w = Math.max(
      window.innerWidth || 0,
      document.documentElement ? document.documentElement.clientWidth : 0,
      root.clientWidth || 0,
    )
    var h = Math.max(
      window.innerHeight || 0,
      document.documentElement ? document.documentElement.clientHeight : 0,
      root.clientHeight || 0,
    )
    return { w: w, h: h }
  }

  if (typeof THREE === 'undefined') {
    fail('Three.js 未加载（内联 lib/three.min.js 缺失或顺序错误）')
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

  var canvasHost = document.createElement('div')
  canvasHost.className = 'canvas-host'
  root.appendChild(canvasHost)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
  } catch (e) {
    fail(
      'WebGL 初始化失败：' +
        (e && e.message ? e.message : String(e)) +
        '。请确认浏览器允许 WebGL。',
    )
    return
  }
  if (!renderer || !renderer.getContext()) {
    fail('WebGL 上下文不可用')
    return
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.05 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(2.4, 1.8, 3.2)
  camera.lookAt(0, 0.4, 0)

  scene.add(new THREE.HemisphereLight(0xbdd4ff, 0x223344, 0.4))
  var dir = new THREE.DirectionalLight(0xffffff, 0.9)
  dir.position.set(3, 5, 2)
  dir.castShadow = true
  dir.shadow.mapSize.set(1024, 1024)
  scene.add(dir)

  var box = null
  var ball = null

  function resize() {
    var size = stageSize()
    var w = Math.max(size.w, 2)
    var h = Math.max(size.h, 2)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, true)
    if (hud) hud.textContent = '3D 轻量 · 天空盒/IBL · ' + w + '×' + h
  }

  resize()
  window.addEventListener('resize', resize)
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(root)
  }

  Promise.all([
    PocketWebGLPretty.applySkyAndEnv(scene, renderer, {
      preset: 'noon',
      fogNear: 8,
      fogFar: 24,
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'mat.paint.albedo',
      roughness: 'mat.paint.roughness',
      normal: 'mat.paint.normal',
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'ground.stone.albedo',
      roughness: 'ground.stone.roughness',
      normal: 'ground.stone.normal',
      repeat: 4,
    }),
  ])
    .then(function (pack) {
      var paint = pack[1]
      var groundMaps = pack[2]
      var ground = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 8),
        new THREE.MeshStandardMaterial({
          map: groundMaps.map,
          roughnessMap: groundMaps.roughnessMap,
          normalMap: groundMaps.normalMap,
          color: 0xffffff,
          roughness: 0.9,
          metalness: 0.08,
          envMapIntensity: 0.3,
        }),
      )
      ground.rotation.x = -Math.PI / 2
      ground.receiveShadow = true
      scene.add(ground)

      box = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({
          map: paint.map,
          roughnessMap: paint.roughnessMap,
          normalMap: paint.normalMap,
          roughness: 0.55,
          metalness: 0.12,
          envMapIntensity: 0.45,
        }),
      )
      box.position.y = 0.55
      box.castShadow = true
      scene.add(box)

      ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 24, 16),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          roughness: 0.3,
          metalness: 0.35,
          envMapIntensity: 0.9,
        }),
      )
      ball.position.set(1.2, 0.35, 0)
      ball.castShadow = true
      scene.add(ball)
    })
    .catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })

  var t0 = performance.now()
  function tick(now) {
    var t = (now - t0) / 1000
    if (box) box.rotation.y = t * 0.7
    if (ball) ball.position.y = 0.35 + Math.sin(t * 2.2) * 0.2
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()
