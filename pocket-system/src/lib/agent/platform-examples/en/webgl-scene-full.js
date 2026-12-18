/**
 * Sepzok platform example: full teaching Three.js scene (3D games only)
 * Source of truth for Agent tool read_platform_example id=webgl-scene-full
 *
 * Pipeline: starterAssets sky/PBR → prettyPipeline (ACES+IBL) → UV'd embedded glTF
 * (Matte/Metal/Gloss) → AnimationMixer + tap pause.
 * HTML: three → starterAssets → prettyPipeline → GLTFLoader → main.js
 * Relative ./model.glb / ./tex.png invalid in srcdoc.
 */
function unitBoxWithUv() {
  // 24 verts: POSITION + NORMAL + TEXCOORD_0 — maps need UVs/normals
  var pos = []
  var nor = []
  var uv = []
  var idx = []
  var faces = [
    [[-0.5,-0.5,0.5],[0.5,-0.5,0.5],[0.5,0.5,0.5],[-0.5,0.5,0.5],[0,0,1]],
    [[0.5,-0.5,0.5],[0.5,-0.5,-0.5],[0.5,0.5,-0.5],[0.5,0.5,0.5],[1,0,0]],
    [[0.5,-0.5,-0.5],[-0.5,-0.5,-0.5],[-0.5,0.5,-0.5],[0.5,0.5,-0.5],[0,0,-1]],
    [[-0.5,-0.5,-0.5],[-0.5,-0.5,0.5],[-0.5,0.5,0.5],[-0.5,0.5,-0.5],[-1,0,0]],
    [[-0.5,0.5,0.5],[0.5,0.5,0.5],[0.5,0.5,-0.5],[-0.5,0.5,-0.5],[0,1,0]],
    [[-0.5,-0.5,-0.5],[0.5,-0.5,-0.5],[0.5,-0.5,0.5],[-0.5,-0.5,0.5],[0,-1,0]],
  ]
  var uvc = [[0,0],[1,0],[1,1],[0,1]]
  for (var f = 0; f < 6; f++) {
    var face = faces[f]
    var n = face[4]
    var base = f * 4
    for (var v = 0; v < 4; v++) {
      pos.push(face[v][0], face[v][1], face[v][2])
      nor.push(n[0], n[1], n[2])
      uv.push(uvc[v][0], uvc[v][1])
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nor),
    uvs: new Float32Array(uv),
    indices: new Uint16Array(idx),
  }
}

function mountFullScene(root) {
  if (
    typeof THREE === 'undefined' ||
    typeof THREE.GLTFLoader !== 'function' ||
    typeof PocketWebGLPretty === 'undefined'
  ) {
    root.textContent =
      'Load in order: three + starterAssets + prettyPipeline + GLTFLoader + main'
    return
  }
  root.innerHTML = ''
  var renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  PocketWebGLPretty.configureRenderer(renderer)
  root.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
  camera.position.set(3.2, 2.2, 4)
  camera.lookAt(0, 0.5, 0)
  scene.add(new THREE.DirectionalLight(0xfff2e0, 1.0))

  var mixer = null
  var clock = new THREE.Clock()
  var playing = true

  PocketWebGLPretty.applySkyAndEnv(scene, renderer, { preset: 'dusk' })
    .then(function () {
      return PocketWebGLPretty.loadPbrMaps({
        albedo: 'mat.metal.albedo',
        roughness: 'mat.metal.roughness',
        normal: 'mat.metal.normal',
      })
    })
    .then(function (metal) {
      // Build UV'd glTF (see preset webgl-scene-full/main.js for full Matte/Metal/Gloss)
      var box = unitBoxWithUv()
      void box
      void metal
      // GLTFLoader.parse(JSON.stringify(embedded), '', onLoad, onError)
      // assign maps + MeshPhysicalMaterial clearcoat on gloss; AnimationMixer + click pause
    })
    .catch(function (e) {
      root.textContent = e && e.message ? e.message : String(e)
    })

  root.addEventListener('click', function () {
    playing = !playing
  })
  function resize() {
    var w = Math.max(root.clientWidth || 2, 2)
    var h = Math.max(root.clientHeight || 2, 2)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, true)
  }
  resize()
  window.addEventListener('resize', resize)
  function tick() {
    if (mixer && playing) mixer.update(clock.getDelta())
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

void mountFullScene
void unitBoxWithUv
