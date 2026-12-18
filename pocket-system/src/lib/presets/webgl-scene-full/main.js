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

  if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader !== 'function') {
    fail(
      'Three.js / GLTFLoader 未加载（需内联 lib/three.min.js → starterAssets → prettyPipeline → GLTFLoader）',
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

  /** Unit box with POSITION + NORMAL + TEXCOORD_0 (24 verts / 36 indices). */
  function unitBoxBuffers() {
    var faces = [
      // +Z
      [
        [-0.5, -0.5, 0.5],
        [0.5, -0.5, 0.5],
        [0.5, 0.5, 0.5],
        [-0.5, 0.5, 0.5],
        [0, 0, 1],
      ],
      // +X
      [
        [0.5, -0.5, 0.5],
        [0.5, -0.5, -0.5],
        [0.5, 0.5, -0.5],
        [0.5, 0.5, 0.5],
        [1, 0, 0],
      ],
      // -Z
      [
        [0.5, -0.5, -0.5],
        [-0.5, -0.5, -0.5],
        [-0.5, 0.5, -0.5],
        [0.5, 0.5, -0.5],
        [0, 0, -1],
      ],
      // -X
      [
        [-0.5, -0.5, -0.5],
        [-0.5, -0.5, 0.5],
        [-0.5, 0.5, 0.5],
        [-0.5, 0.5, -0.5],
        [-1, 0, 0],
      ],
      // +Y
      [
        [-0.5, 0.5, 0.5],
        [0.5, 0.5, 0.5],
        [0.5, 0.5, -0.5],
        [-0.5, 0.5, -0.5],
        [0, 1, 0],
      ],
      // -Y
      [
        [-0.5, -0.5, -0.5],
        [0.5, -0.5, -0.5],
        [0.5, -0.5, 0.5],
        [-0.5, -0.5, 0.5],
        [0, -1, 0],
      ],
    ]
    var uvsCorner = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]
    var pos = []
    var nor = []
    var uv = []
    var idx = []
    for (var f = 0; f < faces.length; f++) {
      var face = faces[f]
      var n = face[4]
      var base = f * 4
      for (var v = 0; v < 4; v++) {
        pos.push(face[v][0], face[v][1], face[v][2])
        nor.push(n[0], n[1], n[2])
        uv.push(uvsCorner[v][0], uvsCorner[v][1])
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

  function embeddedShowcaseGltf() {
    var box = unitBoxBuffers()
    var posB = new Uint8Array(box.positions.buffer)
    var norB = new Uint8Array(box.normals.buffer)
    var uvB = new Uint8Array(box.uvs.buffer)
    var idxB = new Uint8Array(box.indices.buffer)
    var bin = new Uint8Array(
      posB.length + norB.length + uvB.length + idxB.length,
    )
    var o = 0
    bin.set(posB, o)
    o += posB.length
    var norOff = o
    bin.set(norB, o)
    o += norB.length
    var uvOff = o
    bin.set(uvB, o)
    o += uvB.length
    var idxOff = o
    bin.set(idxB, o)
    var b64 = btoa(String.fromCharCode.apply(null, bin))

    function meshPrim(material) {
      return {
        primitives: [
          {
            attributes: { POSITION: 1, NORMAL: 2, TEXCOORD_0: 3 },
            indices: 0,
            material: material,
          },
        ],
      }
    }

    return {
      asset: { version: '2.0', generator: 'sepzok-webgl-scene-full' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [
        { name: 'ShowcaseRoot', children: [1, 2, 3, 4] },
        {
          name: 'MatteCube',
          mesh: 0,
          translation: [-1.35, 0.55, 0],
          scale: [0.9, 1.1, 0.9],
        },
        {
          name: 'MetalCube',
          mesh: 1,
          translation: [0, 0.55, 0],
          scale: [1, 1, 1],
        },
        {
          name: 'GlossCube',
          mesh: 2,
          translation: [1.35, 0.55, 0],
          scale: [0.9, 0.9, 0.9],
        },
        {
          name: 'AccentOrb',
          mesh: 1,
          translation: [0, 1.55, 0],
          scale: [0.35, 0.35, 0.35],
        },
      ],
      meshes: [meshPrim(0), meshPrim(1), meshPrim(2)],
      materials: [
        {
          name: 'MattePaint',
          pbrMetallicRoughness: {
            baseColorFactor: [1, 1, 1, 1],
            metallicFactor: 0.05,
            roughnessFactor: 0.88,
          },
        },
        {
          name: 'BrushedMetal',
          pbrMetallicRoughness: {
            baseColorFactor: [1, 1, 1, 1],
            metallicFactor: 1.0,
            roughnessFactor: 0.28,
          },
        },
        {
          name: 'CandyGloss',
          pbrMetallicRoughness: {
            baseColorFactor: [1, 1, 1, 1],
            metallicFactor: 0.12,
            roughnessFactor: 0.18,
          },
        },
      ],
      buffers: [
        {
          byteLength: bin.length,
          uri: 'data:application/octet-stream;base64,' + b64,
        },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: posB.length, target: 34962 },
        {
          buffer: 0,
          byteOffset: norOff,
          byteLength: norB.length,
          target: 34962,
        },
        {
          buffer: 0,
          byteOffset: uvOff,
          byteLength: uvB.length,
          target: 34962,
        },
        {
          buffer: 0,
          byteOffset: idxOff,
          byteLength: idxB.length,
          target: 34963,
        },
      ],
      accessors: [
        {
          bufferView: 3,
          componentType: 5123,
          count: 36,
          type: 'SCALAR',
        },
        {
          bufferView: 0,
          componentType: 5126,
          count: 24,
          type: 'VEC3',
          max: [0.5, 0.5, 0.5],
          min: [-0.5, -0.5, -0.5],
        },
        {
          bufferView: 1,
          componentType: 5126,
          count: 24,
          type: 'VEC3',
        },
        {
          bufferView: 2,
          componentType: 5126,
          count: 24,
          type: 'VEC2',
        },
      ],
    }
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
  PocketWebGLPretty.configureRenderer(renderer, { exposure: 1.08 })
  canvasHost.appendChild(renderer.domElement)

  var scene = new THREE.Scene()
  var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
  camera.position.set(3.4, 2.4, 4.2)
  camera.lookAt(0, 0.7, 0)

  scene.add(new THREE.HemisphereLight(0xb8d0ff, 0x1a2030, 0.35))
  var key = new THREE.DirectionalLight(0xfff2e0, 1.05)
  key.position.set(4.5, 7, 3)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.near = 0.5
  key.shadow.camera.far = 24
  key.shadow.camera.left = -6
  key.shadow.camera.right = 6
  key.shadow.camera.top = 6
  key.shadow.camera.bottom = -6
  scene.add(key)
  var fill = new THREE.DirectionalLight(0x88aaff, 0.28)
  fill.position.set(-3, 2, -2)
  scene.add(fill)
  var rim = new THREE.PointLight(0xff6688, 0.45, 12)
  rim.position.set(0, 2.2, 2.5)
  scene.add(rim)

  var mixer = null
  var clock = new THREE.Clock()
  var playing = true
  var orb = null
  var camAngle = 0.35
  var ready = false

  function resize() {
    var size = stageSize()
    var w = Math.max(size.w, 2)
    var h = Math.max(size.h, 2)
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
      preset: 'dusk',
      fogNear: 12,
      fogFar: 32,
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'mat.paint.albedo',
      roughness: 'mat.paint.roughness',
      normal: 'mat.paint.normal',
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'mat.metal.albedo',
      roughness: 'mat.metal.roughness',
      normal: 'mat.metal.normal',
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'mat.candy.albedo',
      roughness: 'mat.candy.roughness',
    }),
    PocketWebGLPretty.loadPbrMaps({
      albedo: 'ground.stone.albedo',
      roughness: 'ground.stone.roughness',
      normal: 'ground.stone.normal',
      repeat: 6,
    }),
  ])
    .then(function (pack) {
      var paint = pack[1]
      var metal = pack[2]
      var candy = pack[3]
      var groundMaps = pack[4]

      var ground = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 18),
        new THREE.MeshStandardMaterial({
          map: groundMaps.map,
          roughnessMap: groundMaps.roughnessMap,
          normalMap: groundMaps.normalMap,
          color: 0xffffff,
          roughness: 0.92,
          metalness: 0.08,
          envMapIntensity: 0.35,
        }),
      )
      ground.rotation.x = -Math.PI / 2
      ground.receiveShadow = true
      scene.add(ground)

      for (var i = 0; i < 3; i++) {
        var ring = new THREE.Mesh(
          new THREE.CylinderGeometry(0.62, 0.7, 0.12, 32),
          new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.55,
            metalness: 0.45,
            envMapIntensity: 0.8,
          }),
        )
        ring.position.set(-1.35 + i * 1.35, 0.06, 0)
        ring.receiveShadow = true
        ring.castShadow = true
        scene.add(ring)
      }

      var loader = new THREE.GLTFLoader()
      loader.parse(
        JSON.stringify(embeddedShowcaseGltf()),
        '',
        function (gltf) {
          var model = gltf.scene
          model.traverse(function (obj) {
            if (!obj.isMesh) return
            obj.castShadow = true
            obj.receiveShadow = true
            var mat = obj.material
            if (!mat) return
            var name = (obj.name || '') + '|' + (mat.name || '')
            if (/AccentOrb/i.test(obj.name || '')) {
              obj.geometry = new THREE.SphereGeometry(0.5, 32, 20)
              obj.material = new THREE.MeshStandardMaterial({
                map: metal.map,
                roughnessMap: metal.roughnessMap,
                normalMap: metal.normalMap,
                metalness: 1,
                roughness: 0.22,
                color: 0xffd28a,
                envMapIntensity: 1.2,
              })
              orb = obj
              return
            }
            if (/Matte/i.test(name)) {
              mat.map = paint.map
              mat.roughnessMap = paint.roughnessMap
              mat.normalMap = paint.normalMap
              mat.metalness = 0.05
              mat.roughness = 0.9
              mat.envMapIntensity = 0.25
            } else if (/Metal|Brushed/i.test(name)) {
              mat.map = metal.map
              mat.roughnessMap = metal.roughnessMap
              mat.normalMap = metal.normalMap
              mat.metalness = 1
              mat.roughness = 0.28
              mat.envMapIntensity = 1.15
            } else if (/Gloss|Candy/i.test(name)) {
              obj.material = new THREE.MeshPhysicalMaterial({
                map: candy.map,
                roughnessMap: candy.roughnessMap,
                metalness: 0.12,
                roughness: 0.18,
                clearcoat: 0.85,
                clearcoatRoughness: 0.12,
                envMapIntensity: 1.0,
              })
            }
            if (obj.material) obj.material.needsUpdate = true
          })
          scene.add(model)

          mixer = new THREE.AnimationMixer(model)
          var spin = new THREE.QuaternionKeyframeTrack(
            'ShowcaseRoot.quaternion',
            [0, 4, 8],
            [0, 0, 0, 1, 0, 0.707, 0, 0.707, 0, 0, 0, 1],
          )
          var bob = new THREE.VectorKeyframeTrack(
            'AccentOrb.position',
            [0, 1, 2],
            [0, 1.55, 0, 0, 1.9, 0, 0, 1.55, 0],
          )
          mixer.clipAction(new THREE.AnimationClip('showcase', 8, [spin, bob])).play()

          ready = true
          if (hud) {
            hud.textContent =
              '完整教学：天空盒资产 · IBL · ACES · UV PBR · Mixer · 点按暂停'
          }
        },
        function (err) {
          fail(
            'glTF 解析失败：' +
              (err && err.message ? err.message : String(err)),
          )
        },
      )
    })
    .catch(function (e) {
      fail(e && e.message ? e.message : String(e))
    })

  root.addEventListener('click', function () {
    if (!ready) return
    playing = !playing
    if (hud) {
      hud.textContent = playing
        ? '完整教学：天空盒资产 · IBL · ACES · UV PBR · Mixer · 点按暂停'
        : '已暂停 — 再点继续（AnimationMixer）'
    }
  })

  function tick() {
    var dt = clock.getDelta()
    if (mixer && playing) mixer.update(dt)
    if (playing && ready) {
      camAngle += dt * 0.12
      var r = 5.2
      camera.position.set(Math.sin(camAngle) * r, 2.35, Math.cos(camAngle) * r)
      camera.lookAt(0, 0.75, 0)
    }
    if (orb && playing) orb.rotation.y += dt * 1.8
    renderer.render(scene, camera)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})()
