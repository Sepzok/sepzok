var e=`/**
 * Sepzok WebGL environment kit — ruin / platform / foliage / crystal set pieces.
 * Ids: ruin_pillar · arch · platform · bridge_seg · bush_clump · crystal_spire
 * Qualities: low | medium | high (triangle budget strictly increasing).
 * Requires THREE. Unknown id / quality throws.
 * API mirrors PocketWebGLProps.spawn / list.
 */
;(function (global) {
  var QUALITIES = ['low', 'medium', 'high']
  var ENV_IDS = [
    'ruin_pillar',
    'arch',
    'platform',
    'bridge_seg',
    'bush_clump',
    'crystal_spire',
  ]

  var SEG = {
    low: { box: 1, radial: 6, sphereW: 8, sphereH: 6, detail: 0, cone: 6 },
    medium: { box: 2, radial: 10, sphereW: 12, sphereH: 10, detail: 1, cone: 8 },
    high: { box: 3, radial: 16, sphereW: 18, sphereH: 14, detail: 2, cone: 12 },
  }

  var ENV_TRIANGLES = (function () {
    function boxT(s) {
      return 12 * s.box * s.box
    }
    function cylT(s) {
      return 4 * s.radial
    }
    function coneT(s) {
      return 2 * s.cone
    }
    function octaT(s) {
      return 8 * Math.pow(4, s.detail)
    }
    function sphereT(s) {
      return s.sphereW * s.sphereH * 2
    }
    function torusT(s) {
      // TorusGeometry(radialSegments≈radial, tubularSegments≈radial*2) ≈ 2 * radial * (radial*2)
      return 2 * s.radial * (s.radial * 2)
    }
    function forQ(s) {
      return {
        ruin_pillar: cylT(s) * 2 + boxT(s) * 2,
        arch: cylT(s) * 2 + torusT(s) * 0.5 + boxT(s),
        platform: boxT(s) * 3,
        bridge_seg: boxT(s) * 4 + cylT(s),
        bush_clump: sphereT(s) * 3 + coneT(s),
        crystal_spire: octaT(s) * 2 + cylT(s),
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
        'PocketWebGLEnv: 未知 quality「' +
          quality +
          '」。可用：' +
          QUALITIES.join(' | '),
      )
    }
    return quality
  }

  function requireThree() {
    if (typeof THREE === 'undefined') {
      throw new Error('PocketWebGLEnv: THREE 未加载')
    }
  }

  function stdMat(color, extras) {
    var o = extras || {}
    return new THREE.MeshStandardMaterial({
      color: color,
      roughness: o.roughness != null ? o.roughness : 0.75,
      metalness: o.metalness != null ? o.metalness : 0.08,
      flatShading: !!o.flat,
      emissive: o.emissive != null ? o.emissive : 0x000000,
      emissiveIntensity: o.emissiveIntensity != null ? o.emissiveIntensity : 0,
    })
  }

  function ensureUv(geo) {
    if (!geo.attributes.position) {
      throw new Error('PocketWebGLEnv: mesh missing position')
    }
    if (!geo.attributes.uv) {
      geo.computeBoundingBox()
      var pos = geo.attributes.position
      var uvs = new Float32Array(pos.count * 2)
      var bb = geo.boundingBox
      var dx = bb.max.x - bb.min.x || 1
      var dy = bb.max.y - bb.min.y || 1
      for (var i = 0; i < pos.count; i++) {
        uvs[i * 2] = (pos.getX(i) - bb.min.x) / dx
        uvs[i * 2 + 1] = (pos.getY(i) - bb.min.y) / dy
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    }
    if (!geo.attributes.normal) geo.computeVertexNormals()
    return geo
  }

  function makeRuinPillar(s) {
    var root = new THREE.Group()
    var shaft = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.28, 0.34, 2.4, s.radial)),
      stdMat(0x8a8680, { roughness: 0.9, flat: true }),
    )
    shaft.position.y = 1.2
    shaft.castShadow = true
    shaft.receiveShadow = true
    root.add(shaft)
    var crack = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.12, 1.1, 0.55, s.box, s.box, 1)),
      stdMat(0x5a564e, { roughness: 0.95 }),
    )
    crack.position.set(0.22, 1.4, 0)
    root.add(crack)
    var capital = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.42, 0.3, 0.28, s.radial)),
      stdMat(0x9a968e, { roughness: 0.85 }),
    )
    capital.position.y = 2.5
    capital.castShadow = true
    root.add(capital)
    var rubble = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.7, 0.22, 0.5, s.box, 1, s.box)),
      stdMat(0x6a665e, { roughness: 0.95 }),
    )
    rubble.position.set(0.35, 0.11, 0.15)
    rubble.rotation.y = 0.4
    root.add(rubble)
    return root
  }

  function makeArch(s) {
    var root = new THREE.Group()
    var mat = stdMat(0x7a756c, { roughness: 0.88, flat: true })
    var L = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.22, 0.26, 2.0, s.radial)),
      mat,
    )
    L.position.set(-0.85, 1.0, 0)
    L.castShadow = true
    root.add(L)
    var R = L.clone()
    R.position.x = 0.85
    root.add(R)
    var curve = new THREE.Mesh(
      ensureUv(new THREE.TorusGeometry(0.85, 0.2, Math.max(6, s.radial - 2), s.radial)),
      mat,
    )
    curve.rotation.x = Math.PI / 2
    curve.rotation.z = Math.PI
    curve.position.y = 2.0
    // Half-arch look: scale Y negative then clip via second box mask — use half torus approx with box lintel + torus top
    curve.scale.set(1, 1, 0.55)
    curve.castShadow = true
    root.add(curve)
    var lintel = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(2.0, 0.28, 0.5, s.box, 1, 1)),
      stdMat(0x6e6a62, { roughness: 0.9 }),
    )
    lintel.position.y = 2.05
    root.add(lintel)
    return root
  }

  function makePlatform(s) {
    var root = new THREE.Group()
    var top = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(2.4, 0.18, 2.4, s.box, 1, s.box)),
      stdMat(0x6b7a6a, { roughness: 0.85 }),
    )
    top.position.y = 0.55
    top.castShadow = true
    top.receiveShadow = true
    root.add(top)
    var rim = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(2.55, 0.1, 2.55, s.box, 1, s.box)),
      stdMat(0x4a5548, { roughness: 0.9 }),
    )
    rim.position.y = 0.42
    root.add(rim)
    var leg = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.35, 0.5, 0.35, 1, s.box, 1)),
      stdMat(0x556055, { roughness: 0.9 }),
    )
    ;[
      [-0.9, -0.9],
      [0.9, -0.9],
      [-0.9, 0.9],
      [0.9, 0.9],
    ].forEach(function (p) {
      var m = leg.clone()
      m.position.set(p[0], 0.25, p[1])
      m.castShadow = true
      root.add(m)
    })
    return root
  }

  function makeBridgeSeg(s) {
    var root = new THREE.Group()
    var plank = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(2.2, 0.12, 0.9, s.box, 1, s.box)),
      stdMat(0x8b6a45, { roughness: 0.88 }),
    )
    plank.position.y = 0.35
    plank.castShadow = true
    plank.receiveShadow = true
    root.add(plank)
    var railL = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(2.2, 0.08, 0.08, s.box, 1, 1)),
      stdMat(0x5a4030, { roughness: 0.9 }),
    )
    railL.position.set(0, 0.7, 0.4)
    root.add(railL)
    var railR = railL.clone()
    railR.position.z = -0.4
    root.add(railR)
    var post = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.05, 0.06, 0.55, s.radial)),
      stdMat(0x4a3428, { roughness: 0.9 }),
    )
    ;[
      [-0.95, 0.4],
      [0.95, 0.4],
      [-0.95, -0.4],
      [0.95, -0.4],
    ].forEach(function (p) {
      var m = post.clone()
      m.position.set(p[0], 0.45, p[1])
      root.add(m)
    })
    var under = new THREE.Mesh(
      ensureUv(new THREE.BoxGeometry(0.15, 0.35, 0.8, 1, s.box, 1)),
      stdMat(0x6a5038, { roughness: 0.92 }),
    )
    under.position.set(0, 0.15, 0)
    root.add(under)
    return root
  }

  function makeBushClump(s) {
    var root = new THREE.Group()
    var leaf = stdMat(0x3d8f4a, { roughness: 0.95, flat: true })
    var dark = stdMat(0x2a6a35, { roughness: 0.95, flat: true })
    var a = new THREE.Mesh(
      ensureUv(new THREE.SphereGeometry(0.55, s.sphereW, s.sphereH)),
      leaf,
    )
    a.position.set(0, 0.45, 0)
    a.castShadow = true
    root.add(a)
    var b = new THREE.Mesh(
      ensureUv(new THREE.SphereGeometry(0.4, s.sphereW, s.sphereH)),
      dark,
    )
    b.position.set(0.35, 0.35, 0.15)
    root.add(b)
    var c = new THREE.Mesh(
      ensureUv(new THREE.SphereGeometry(0.38, s.sphereW, s.sphereH)),
      leaf,
    )
    c.position.set(-0.3, 0.32, -0.2)
    root.add(c)
    var trunk = new THREE.Mesh(
      ensureUv(new THREE.ConeGeometry(0.18, 0.45, s.cone)),
      stdMat(0x5a4030, { roughness: 0.9 }),
    )
    trunk.position.y = 0.15
    root.add(trunk)
    return root
  }

  function makeCrystalSpire(s) {
    var root = new THREE.Group()
    var mat = stdMat(0x66e0ff, {
      roughness: 0.25,
      metalness: 0.45,
      emissive: 0x2288aa,
      emissiveIntensity: 0.45,
    })
    var main = new THREE.Mesh(
      ensureUv(new THREE.OctahedronGeometry(0.55, s.detail)),
      mat,
    )
    main.position.y = 1.1
    main.scale.set(0.7, 1.8, 0.7)
    main.castShadow = true
    root.add(main)
    var side = new THREE.Mesh(
      ensureUv(new THREE.OctahedronGeometry(0.28, s.detail)),
      stdMat(0xc040ff, {
        roughness: 0.3,
        metalness: 0.5,
        emissive: 0x8020aa,
        emissiveIntensity: 0.5,
      }),
    )
    side.position.set(0.35, 0.55, 0.1)
    side.scale.set(0.6, 1.4, 0.6)
    root.add(side)
    var base = new THREE.Mesh(
      ensureUv(new THREE.CylinderGeometry(0.35, 0.45, 0.35, s.radial)),
      stdMat(0x4a5560, { roughness: 0.85 }),
    )
    base.position.y = 0.18
    base.receiveShadow = true
    root.add(base)
    return root
  }

  var BUILDERS = {
    ruin_pillar: makeRuinPillar,
    arch: makeArch,
    platform: makePlatform,
    bridge_seg: makeBridgeSeg,
    bush_clump: makeBushClump,
    crystal_spire: makeCrystalSpire,
  }

  /**
   * @param {string} id
   * @param {{ color?: number, scale?: number, quality?: string }} [opts]
   */
  function spawn(id, opts) {
    requireThree()
    if (typeof id !== 'string' || !BUILDERS[id]) {
      throw new Error(
        'PocketWebGLEnv.spawn: 未知 id「' +
          id +
          '」。可用：' +
          ENV_IDS.join(', '),
      )
    }
    var o = opts || {}
    var quality = resolveQuality(o.quality)
    var s = SEG[quality]
    var root = BUILDERS[id](s)
    root.name = 'Env_' + id
    root.userData.envId = id
    root.userData.quality = quality
    root.userData.triangles = ENV_TRIANGLES[quality][id]
    root.traverse(function (obj) {
      if (obj.isMesh && obj.geometry) {
        ensureUv(obj.geometry)
        if (!obj.geometry.attributes.normal) {
          throw new Error('PocketWebGLEnv: missing normal on ' + id)
        }
        if (!obj.geometry.attributes.uv) {
          throw new Error('PocketWebGLEnv: missing uv on ' + id)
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
    return ENV_IDS.slice()
  }

  ;(function validateTris() {
    for (var i = 0; i < ENV_IDS.length; i++) {
      var id = ENV_IDS[i]
      var L = ENV_TRIANGLES.low[id]
      var M = ENV_TRIANGLES.medium[id]
      var H = ENV_TRIANGLES.high[id]
      if (!(H > M && M > L)) {
        throw new Error(
          'PocketWebGLEnv: triangle budget not strict for ' +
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

  global.PocketWebGLEnv = {
    version: 1,
    qualities: QUALITIES.slice(),
    ids: ENV_IDS.slice(),
    triangleCounts: ENV_TRIANGLES,
    segments: SEG,
    list: list,
    spawn: spawn,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`;export{e as default};