var e=`/**
 * Sepzok WebGL props kit — low-poly props with position/normal/uv.
 * Qualities: low | medium | high (triangle budget strictly increasing).
 * Requires THREE. Unknown id / quality throws.
 */
;(function (global) {
  var QUALITIES = ['low', 'medium', 'high']
  var PROP_IDS = [
    'crate',
    'crystal',
    'tree',
    'rock',
    'tower_stub',
    'blade',
    'staff',
    'barrel',
    'barrel_fire',
    'chest',
    'lantern',
    'fence',
    'signpost',
    'mushroom',
    'ore_node',
  ]

  /** Segment budgets — high > medium > low (drives triangle counts). */
  var SEG = {
    low: { box: 1, radial: 6, sphereW: 8, sphereH: 6, detail: 0, cone: 6 },
    medium: { box: 2, radial: 10, sphereW: 12, sphereH: 10, detail: 1, cone: 8 },
    high: { box: 3, radial: 16, sphereW: 18, sphereH: 14, detail: 2, cone: 12 },
  }

  /**
   * Honest triangle estimates from Three.js geometry formulas used below.
   * Box: 12 * sx*sy*sz; Cylinder open-ish ~ 4*radial; Cone ~ 2*radial; etc.
   */
  var PROP_TRIANGLES = (function () {
    function boxT(s) {
      // BoxGeometry equal segments s → 12 * s² triangles
      return 12 * s.box * s.box
    }
    function cylT(s) {
      return 4 * s.radial
    }
    function coneT(s) {
      return 2 * s.cone
    }
    function octaT(s) {
      // OctahedronGeometry(r, detail) ≈ 8 * 4^detail
      return 8 * Math.pow(4, s.detail)
    }
    function dodecaT(s) {
      // Dodecahedron detail 0 = 36 tris; detail adds subdivision
      return 36 * Math.pow(4, s.detail)
    }
    function sphereT(s) {
      return s.sphereW * s.sphereH * 2
    }
    function forQ(s) {
      return {
        crate: boxT(s) + boxT(s),
        crystal: octaT(s),
        tree: cylT(s) + coneT(s),
        rock: dodecaT(s),
        tower_stub: cylT(s) * 3,
        blade: boxT(s) * 2 + cylT(s),
        staff: cylT(s) + sphereT(s),
        barrel: cylT(s) * 3,
        barrel_fire: cylT(s) * 3 + coneT(s) + sphereT(s),
        chest: boxT(s) * 3,
        lantern: cylT(s) + sphereT(s) + boxT(s),
        fence: boxT(s) * 5,
        signpost: cylT(s) + boxT(s),
        mushroom: cylT(s) + sphereT(s),
        ore_node: dodecaT(s) + octaT(s),
      }
    }
    return {
      low: forQ(SEG.low),
      medium: forQ(SEG.medium),
      high: forQ(SEG.high),
    }
  })()

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error(
        'PocketWebGLProps: 未知 quality「' +
          quality +
          '」。可用：' +
          QUALITIES.join(' | '),
      )
    }
    return quality
  }

  function requireThree() {
    if (typeof THREE === 'undefined') {
      throw new Error('PocketWebGLProps: THREE 未加载')
    }
  }

  function stdMat(color, extras) {
    var o = extras || {}
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: o.roughness != null ? o.roughness : 0.7,
      metalness: o.metalness != null ? o.metalness : 0.05,
      flatShading: !!o.flat,
    })
  }

  function ensureUv(geo) {
    if (!geo.attributes.position) {
      throw new Error('PocketWebGLProps: mesh missing position')
    }
    if (!geo.attributes.uv) {
      // Generate planar UV from bounding box if missing
      geo.computeBoundingBox()
      var pos = geo.attributes.position
      var uvs = new Float32Array((pos.count || pos.array.length / 3) * 2)
      var bb = geo.boundingBox
      var dx = bb.max.x - bb.min.x || 1
      var dy = bb.max.y - bb.min.y || 1
      for (var i = 0; i < pos.count; i++) {
        var x = pos.getX(i)
        var y = pos.getY(i)
        uvs[i * 2] = (x - bb.min.x) / dx
        uvs[i * 2 + 1] = (y - bb.min.y) / dy
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    }
    if (!geo.attributes.normal) geo.computeVertexNormals()
    return geo
  }

  function makeCrate(s) {
    var b = s.box
    var geo = ensureUv(new THREE.BoxGeometry(1, 1, 1, b, b, b))
    var mesh = new THREE.Mesh(geo, stdMat(0xb8895a, { roughness: 0.85 }))
    mesh.castShadow = true
    mesh.receiveShadow = true
    var frame = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(1.02, 0.08, 1.02, b, 1, b)),
      stdMat(0x6b4a2e, { roughness: 0.9 }),
    )
    frame.position.y = 0.46
    var root = new THREE.Group()
    root.add(mesh)
    root.add(frame)
    return root
  }

  function makeCrystal(s) {
    var geo = ensureUv(new THREE.OctahedronGeometry(0.55, s.detail))
    var mat = stdMat(0x66e0ff, { roughness: 0.2, metalness: 0.35 })
    mat.emissive = new THREE.Color(0x1188aa)
    mat.emissiveIntensity = 0.35
    var mesh = new THREE.Mesh(geo, mat)
    mesh.castShadow = true
    mesh.position.y = 0.55
    mesh.rotation.y = Math.PI / 6
    var root = new THREE.Group()
    root.add(mesh)
    return root
  }

  function makeTree(s) {
    var trunk = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.12, 0.18, 0.9, s.radial)),
      stdMat(0x6b4423, { roughness: 0.95 }),
    )
    trunk.position.y = 0.45
    trunk.castShadow = true
    var foliage = new THREE.Mesh(
      ensureUv(new THREE.ConeGeometry(0.7, 1.2, s.cone)),
      stdMat(0x2f8f4e, { roughness: 0.8, flat: true }),
    )
    foliage.position.y = 1.35
    foliage.castShadow = true
    var root = new THREE.Group()
    root.add(trunk)
    root.add(foliage)
    return root
  }

  function makeRock(s) {
    var geo = ensureUv(new THREE.DodecahedronGeometry(0.55, s.detail))
    geo.scale(1.2, 0.7, 1)
    var mesh = new THREE.Mesh(geo, stdMat(0x7a7f86, { roughness: 0.95, flat: true }))
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.position.y = 0.25
    var root = new THREE.Group()
    root.add(mesh)
    return root
  }

  function makeTowerStub(s) {
    var r = s.radial
    var base = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.55, 0.65, 0.35, r)),
      stdMat(0x8a9098, { roughness: 0.9 }),
    )
    base.position.y = 0.175
    base.castShadow = true
    var shaft = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.35, 0.4, 1.4, r)),
      stdMat(0x9aa0a8, { roughness: 0.85 }),
    )
    shaft.position.y = 1.05
    shaft.castShadow = true
    var top = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.5, 0.35, 0.25, r)),
      stdMat(0xb0b6be, { roughness: 0.8 }),
    )
    top.position.y = 1.85
    var root = new THREE.Group()
    root.add(base)
    root.add(shaft)
    root.add(top)
    return root
  }

  function makeBlade(s) {
    var b = s.box
    var blade = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.08, 1.1, 0.02, 1, b * 2, 1)),
      stdMat(0xcfd6e0, { roughness: 0.25, metalness: 0.7 }),
    )
    blade.position.y = 0.75
    blade.castShadow = true
    var guard = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.35, 0.06, 0.08, b, 1, 1)),
      stdMat(0xd4a017, { roughness: 0.4, metalness: 0.5 }),
    )
    guard.position.y = 0.2
    var hilt = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.04, 0.05, 0.28, s.radial)),
      stdMat(0x4a3020, { roughness: 0.85 }),
    )
    hilt.position.y = 0.05
    var root = new THREE.Group()
    root.add(blade)
    root.add(guard)
    root.add(hilt)
    return root
  }

  function makeStaff(s) {
    var shaft = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.04, 0.05, 1.6, s.radial)),
      stdMat(0x6b4423, { roughness: 0.9 }),
    )
    shaft.position.y = 0.8
    shaft.castShadow = true
    var orb = new THREE.Mesh(
      ensureUv(new THREE.SphereGeometry(0.14, s.sphereW, s.sphereH)),
      stdMat(0x88eeff, { roughness: 0.2, metalness: 0.3 }),
    )
    orb.material.emissive = new THREE.Color(0x2288aa)
    orb.material.emissiveIntensity = 0.45
    orb.position.y = 1.7
    var root = new THREE.Group()
    root.add(shaft)
    root.add(orb)
    return root
  }

  function makeBarrel(s) {
    var body = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.38, 0.4, 0.85, s.radial)),
      stdMat(0x8b5a2b, { roughness: 0.9 }),
    )
    body.position.y = 0.42
    body.castShadow = true
    var hoop = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.41, 0.41, 0.06, s.radial)),
      stdMat(0x4a4038, { roughness: 0.6, metalness: 0.4 }),
    )
    hoop.position.y = 0.55
    var lid = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.36, 0.36, 0.06, s.radial)),
      stdMat(0x6b4423, { roughness: 0.85 }),
    )
    lid.position.y = 0.88
    var root = new THREE.Group()
    root.add(body)
    root.add(hoop)
    root.add(lid)
    return root
  }

  function makeBarrelFire(s) {
    var root = makeBarrel(s)
    var flame = new THREE.Mesh(
      ensureUv(new THREE.ConeGeometry(0.22, 0.55, s.cone)),
      stdMat(0xff6622, { roughness: 0.4, flat: true }),
    )
    flame.material.emissive = new THREE.Color(0xff4400)
    flame.material.emissiveIntensity = 0.8
    flame.position.y = 1.2
    var glow = new THREE.Mesh(
      ensureUv(new THREE.SphereGeometry(0.12, s.sphereW, s.sphereH)),
      stdMat(0xffaa44, { roughness: 0.3 }),
    )
    glow.material.emissive = new THREE.Color(0xff8800)
    glow.material.emissiveIntensity = 0.9
    glow.position.y = 1.0
    root.add(flame)
    root.add(glow)
    return root
  }

  function makeChest(s) {
    var b = s.box
    var base = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.9, 0.45, 0.55, b, b, b)),
      stdMat(0xa67c3d, { roughness: 0.85 }),
    )
    base.position.y = 0.22
    base.castShadow = true
    var lid = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.92, 0.18, 0.57, b, 1, b)),
      stdMat(0x8b5a2b, { roughness: 0.8 }),
    )
    lid.position.y = 0.52
    var lock = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.12, 0.14, 0.08, 1, 1, 1)),
      stdMat(0xd4a017, { roughness: 0.35, metalness: 0.55 }),
    )
    lock.position.set(0, 0.4, 0.3)
    var root = new THREE.Group()
    root.add(base)
    root.add(lid)
    root.add(lock)
    return root
  }

  function makeLantern(s) {
    var post = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.04, 0.05, 0.7, s.radial)),
      stdMat(0x3a3a42, { roughness: 0.7, metalness: 0.3 }),
    )
    post.position.y = 0.35
    var cage = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.28, 0.32, 0.28, s.box, s.box, s.box)),
      stdMat(0x555560, { roughness: 0.5, metalness: 0.4 }),
    )
    cage.position.y = 0.85
    var bulb = new THREE.Mesh(
      ensureUv(new THREE.SphereGeometry(0.1, s.sphereW, s.sphereH)),
      stdMat(0xffee88, { roughness: 0.2 }),
    )
    bulb.material.emissive = new THREE.Color(0xffcc44)
    bulb.material.emissiveIntensity = 0.7
    bulb.position.y = 0.85
    var root = new THREE.Group()
    root.add(post)
    root.add(cage)
    root.add(bulb)
    return root
  }

  function makeFence(s) {
    var b = s.box
    var root = new THREE.Group()
    var mat = stdMat(0x8b7355, { roughness: 0.9 })
    for (var i = 0; i < 3; i++) {
      var post = new THREE.Mesh(
        ensureUv(new THREE.BoxGeometry(0.08, 0.7, 0.08, 1, b, 1)),
        mat,
      )
      post.position.set(-0.5 + i * 0.5, 0.35, 0)
      post.castShadow = true
      root.add(post)
    }
    var rail = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(1.1, 0.06, 0.05, b, 1, 1)),
      mat,
    )
    rail.position.y = 0.45
    root.add(rail)
    var rail2 = rail.clone()
    rail2.position.y = 0.25
    root.add(rail2)
    return root
  }

  function makeSignpost(s) {
    var pole = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.05, 0.06, 1.4, s.radial)),
      stdMat(0x6b4423, { roughness: 0.92 }),
    )
    pole.position.y = 0.7
    pole.castShadow = true
    var board = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.7, 0.35, 0.06, s.box, s.box, 1)),
      stdMat(0xc4a574, { roughness: 0.85 }),
    )
    board.position.set(0.25, 1.15, 0)
    var root = new THREE.Group()
    root.add(pole)
    root.add(board)
    return root
  }

  function makeMushroom(s) {
    var stem = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.08, 0.12, 0.35, s.radial)),
      stdMat(0xf0e6d0, { roughness: 0.8 }),
    )
    stem.position.y = 0.18
    var cap = new THREE.Mesh(
      ensureUv(new THREE.SphereGeometry(0.28, s.sphereW, s.sphereH, 0, Math.PI * 2, 0, Math.PI / 2)),
      stdMat(0xd64545, { roughness: 0.7 }),
    )
    cap.position.y = 0.38
    cap.castShadow = true
    var root = new THREE.Group()
    root.add(stem)
    root.add(cap)
    return root
  }

  function makeOreNode(s) {
    var rock = new THREE.Mesh(
      ensureUv(new THREE.DodecahedronGeometry(0.45, s.detail)),
      stdMat(0x5a5f66, { roughness: 0.95, flat: true }),
    )
    rock.position.y = 0.3
    rock.castShadow = true
    var crystal = new THREE.Mesh(
      ensureUv(new THREE.OctahedronGeometry(0.22, s.detail)),
      stdMat(0x88ffaa, { roughness: 0.25, metalness: 0.4 }),
    )
    crystal.material.emissive = new THREE.Color(0x22aa55)
    crystal.material.emissiveIntensity = 0.4
    crystal.position.set(0.15, 0.55, 0.05)
    crystal.rotation.z = 0.3
    var root = new THREE.Group()
    root.add(rock)
    root.add(crystal)
    return root
  }

  var BUILDERS = {
    crate: makeCrate,
    crystal: makeCrystal,
    tree: makeTree,
    rock: makeRock,
    tower_stub: makeTowerStub,
    blade: makeBlade,
    staff: makeStaff,
    barrel: makeBarrel,
    barrel_fire: makeBarrelFire,
    chest: makeChest,
    lantern: makeLantern,
    fence: makeFence,
    signpost: makeSignpost,
    mushroom: makeMushroom,
    ore_node: makeOreNode,
  }

  /**
   * @param {string} id
   * @param {{ color?: number, scale?: number, quality?: string }} [opts]
   */
  function spawn(id, opts) {
    requireThree()
    if (typeof id !== 'string' || !BUILDERS[id]) {
      throw new Error(
        'PocketWebGLProps.spawn: 未知 id「' +
          id +
          '」。可用：' +
          PROP_IDS.join(', '),
      )
    }
    var o = opts || {}
    var quality = resolveQuality(o.quality)
    var s = SEG[quality]
    var root = BUILDERS[id](s)
    root.name = 'Prop_' + id
    root.userData.propId = id
    root.userData.quality = quality
    root.userData.triangles = PROP_TRIANGLES[quality][id]
    // Ensure every mesh has position+normal+uv
    root.traverse(function (obj) {
      if (obj.isMesh && obj.geometry) {
        ensureUv(obj.geometry)
        if (!obj.geometry.attributes.normal) {
          throw new Error('PocketWebGLProps: missing normal on ' + id)
        }
        if (!obj.geometry.attributes.uv) {
          throw new Error('PocketWebGLProps: missing uv on ' + id)
        }
      }
    })
    if (typeof o.scale === 'number') root.scale.setScalar(o.scale)
    if (o.color != null) {
      root.traverse(function (obj) {
        if (obj.isMesh && obj.material && obj.material.color) {
          obj.material = obj.material.clone()
          obj.material.color.setHex(o.color)
        }
      })
    }
    return root
  }

  function list() {
    return PROP_IDS.slice()
  }

  // Validate triangle budgets at load (strict high > medium > low)
  ;(function validateTris() {
    for (var i = 0; i < PROP_IDS.length; i++) {
      var id = PROP_IDS[i]
      var L = PROP_TRIANGLES.low[id]
      var M = PROP_TRIANGLES.medium[id]
      var H = PROP_TRIANGLES.high[id]
      if (!(H > M && M > L)) {
        throw new Error(
          'PocketWebGLProps: triangle budget not strict for ' +
            id +
            ' (' +
            L +
            '/' +
            M +
            '/' +
            H +
            ')',
        )
      }
    }
  })()

  global.PocketWebGLProps = {
    version: 2,
    qualities: QUALITIES.slice(),
    ids: PROP_IDS.slice(),
    triangleCounts: PROP_TRIANGLES,
    segments: SEG,
    list: list,
    spawn: spawn,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`;export{e as default};