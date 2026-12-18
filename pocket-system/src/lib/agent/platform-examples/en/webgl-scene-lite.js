/**
 * Sepzok platform example: lightweight Three.js scene (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-scene-lite
 *
 * Requires Studio 3D games. Classic UMD only — no ESM / import maps / npm.
 * Prefer workspace lib/three.min.js + lib/starterAssets.js + lib/prettyPipeline.js
 * (host inlines by HTML script order). Do NOT use relative ./tex.png.
 */
function mountLiteScene(root) {
  if (typeof THREE === 'undefined') {
    root.textContent =
      'Three.js is not loaded: include in order lib/three.min.js → starterAssets → prettyPipeline → main.js'
    return
  }
  if (typeof PocketWebGLPretty === 'undefined' || typeof PocketWebGLAssets === 'undefined') {
    root.textContent = 'Missing PocketWebGLPretty / PocketWebGLAssets (starterAssets + prettyPipeline)'
    return
  }
  root.innerHTML = ''
  root.style.cssText =
    'margin:0;width:100%;height:100%;min-height:100dvh;background:#0b1220;position:relative;'

  var host = document.createElement('div')
  host.style.cssText = 'position:absolute;inset:0;'
  root.appendChild(host)

  var renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
  } catch (e) {
    root.textContent = 'WebGL is not available: ' + (e && e.message ? e.message : String(e))
    return
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer)
  host.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(2.4, 1.8, 3.2)
  camera.lookAt(0, 0.4, 0)

  scene.add(new THREE.HemisphereLight(0xbdd4ff, 0x223344, 0.4))
  var dir = new THREE.DirectionalLight(0xffffff, 0.9)
  dir.position.set(3, 5, 2)
  dir.castShadow = true
  scene.add(dir)

  var box = null
  Promise.all([
    PocketWebGLPretty.applySkyAndEnv(scene, renderer, { preset: 'noon' }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'mat.paint.albedo',
      roughness: 'mat.paint.roughness',
      normal: 'mat.paint.normal',
    }),
  ]).then(function (pack) {
    var paint = pack[1]
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }),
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
        roughness: 0.5,
        metalness: 0.12,
        envMapIntensity: 0.5,
      }),
    )
    box.position.y = 0.55
    box.castShadow = true
    scene.add(box)
  }).catch(function (e) {
    root.textContent = e && e.message ? e.message : String(e)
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

  var t0 = performance.now()
  function tick(now) {
    if (box) box.rotation.y = ((now - t0) / 1000) * 0.7
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

// HTML: three → starterAssets → prettyPipeline → main.js
// mountLiteScene(document.body)
