/**
 * Sepzok WebGL world kit — dual-biome heightfield open world (Three r128 UMD).
 * Requires THREE. HTML: three → … → worldKit → main
 *
 * Meadow (SW) ↔ Neon ruins (NE) blend on one continuous map.
 * API: createHeightField / sampleHeight / biomeWeight / clampToWorld /
 *      buildTerrainMesh / placeScatter / LANDMARK_DEFS
 */
;(function (global) {
  var DEFAULT_RADIUS = 92
  var DEFAULT_SEG = 96

  function requireThree() {
    if (typeof THREE === 'undefined') {
      throw new Error('PocketWorldKit: THREE 未加载')
    }
  }

  function hash2(x, z) {
    var n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
    return n - Math.floor(n)
  }

  function smoothstep(a, b, x) {
    var t = Math.max(0, Math.min(1, (x - a) / (b - a || 1)))
    return t * t * (3 - 2 * t)
  }

  function noise2(x, z) {
    var xi = Math.floor(x)
    var zi = Math.floor(z)
    var xf = x - xi
    var zf = z - zi
    var u = xf * xf * (3 - 2 * xf)
    var v = zf * zf * (3 - 2 * zf)
    var a = hash2(xi, zi)
    var b = hash2(xi + 1, zi)
    var c = hash2(xi, zi + 1)
    var d = hash2(xi + 1, zi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }

  function fbm(x, z, oct) {
    var amp = 1
    var freq = 1
    var sum = 0
    var norm = 0
    for (var i = 0; i < (oct || 4); i++) {
      sum += noise2(x * freq, z * freq) * amp
      norm += amp
      amp *= 0.5
      freq *= 2.05
    }
    return sum / (norm || 1)
  }

  /**
   * Biome weight in [0,1]: 0 = meadow (SW), 1 = neon (NE).
   * Continuous blend — not two separate maps.
   */
  function biomeWeight(x, z, radius) {
    var r = radius || DEFAULT_RADIUS
    var nx = x / r
    var nz = z / r
    // Diagonal gradient SW→NE + soft noise for coastline of biomes
    var g = (nx + nz) * 0.5 + 0.5
    g += (fbm(nx * 1.8 + 3, nz * 1.8 - 2, 3) - 0.5) * 0.28
    return Math.max(0, Math.min(1, g))
  }

  function sampleHeight(x, z, radius) {
    var r = radius || DEFAULT_RADIUS
    var dist = Math.hypot(x, z)
    var edge = smoothstep(r * 0.82, r * 1.02, dist)
    var bw = biomeWeight(x, z, r)
    var meadow =
      fbm(x * 0.045, z * 0.045, 5) * 2.4 +
      fbm(x * 0.12, z * 0.12, 3) * 0.85
    var neon =
      fbm(x * 0.055 + 20, z * 0.055 - 11, 4) * 1.6 +
      Math.pow(fbm(x * 0.2, z * 0.2, 2), 2) * 1.8
    var h = meadow * (1 - bw) + neon * bw
    // Rim cliffs / water drop outside playable radius
    h = h * (1 - edge) - edge * 6.5
    // Soft central plateau so spawn is walkable
    var center = 1 - smoothstep(0, 18, dist)
    h = h * (1 - center * 0.35) + center * 0.35
    return h
  }

  function createHeightField(opts) {
    var o = opts || {}
    var radius = typeof o.radius === 'number' ? o.radius : DEFAULT_RADIUS
    var seg = typeof o.segments === 'number' ? o.segments : DEFAULT_SEG
    return {
      radius: radius,
      segments: seg,
      heightAt: function (x, z) {
        return sampleHeight(x, z, radius)
      },
      biomeAt: function (x, z) {
        return biomeWeight(x, z, radius)
      },
      clamp: function (x, z, margin) {
        return clampToWorld(x, z, radius, margin)
      },
    }
  }

  function clampToWorld(x, z, radius, margin) {
    var r = (radius || DEFAULT_RADIUS) - (typeof margin === 'number' ? margin : 2.5)
    var d = Math.hypot(x, z)
    if (d <= r) return { x: x, z: z, bounced: false }
    var s = r / (d || 1)
    return { x: x * s, z: z * s, bounced: true }
  }

  /**
   * Colored heightfield terrain with vertex biome tint (meadow green ↔ neon slate).
   */
  function buildTerrainMesh(field, opts) {
    requireThree()
    var o = opts || {}
    var radius = field.radius
    var seg = field.segments
    var geo = new THREE.PlaneGeometry(radius * 2.05, radius * 2.05, seg, seg)
    geo.rotateX(-Math.PI / 2)
    var pos = geo.attributes.position
    var colors = new Float32Array(pos.count * 3)
    var meadowCol = new THREE.Color(o.meadowColor != null ? o.meadowColor : 0x459a58)
    var soilCol = new THREE.Color(o.soilColor != null ? o.soilColor : 0x7a6a42)
    var neonCol = new THREE.Color(o.neonColor != null ? o.neonColor : 0x243044)
    var rustCol = new THREE.Color(o.rustColor != null ? o.rustColor : 0x4a3070)
    var tmp = new THREE.Color()
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i)
      var z = pos.getZ(i)
      var h = field.heightAt(x, z)
      pos.setY(i, h)
      var bw = field.biomeAt(x, z)
      var n = fbm(x * 0.08, z * 0.08, 2)
      tmp.copy(meadowCol).lerp(soilCol, n * 0.45)
      var neonT = tmp.clone().copy(neonCol).lerp(rustCol, n * 0.55)
      tmp.lerp(neonT, bw)
      // Water rim tint
      if (h < -0.4) tmp.lerp(new THREE.Color(0x1a4050), 0.65)
      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }
    pos.needsUpdate = true
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.06,
      flatShading: false,
    })
    var mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.castShadow = false
    return mesh
  }

  function placeScatter(field, scene, opts) {
    requireThree()
    var o = opts || {}
    var group = new THREE.Group()
    group.name = 'worldScatter'
    var obstacles = []
    var radius = field.radius
    var treeCount = o.treeCount != null ? o.treeCount : 70
    var bushCount = o.bushCount != null ? o.bushCount : 55
    var rockCount = o.rockCount != null ? o.rockCount : 40
    var ruinCount = o.ruinCount != null ? o.ruinCount : 28
    var neonCount = o.neonCount != null ? o.neonCount : 32

    var bark = new THREE.MeshStandardMaterial({
      color: 0x5a3a22,
      roughness: 0.94,
    })
    var leaf = new THREE.MeshStandardMaterial({
      color: 0x3f9a58,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
    var bushMat = new THREE.MeshStandardMaterial({
      color: 0x4a7a3a,
      roughness: 0.85,
    })
    var rockMat = new THREE.MeshStandardMaterial({
      color: 0x6a7380,
      roughness: 0.9,
      metalness: 0.08,
    })
    var ruinMat = new THREE.MeshStandardMaterial({
      color: 0x7a7580,
      roughness: 0.86,
      metalness: 0.12,
    })
    var neonPanel = new THREE.MeshStandardMaterial({
      color: 0x1a2230,
      emissive: 0x22e0c8,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.65,
    })
    var neonPillar = new THREE.MeshStandardMaterial({
      color: 0x2a2038,
      emissive: 0xb44cff,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.7,
    })

    function pushObs(x, z, r) {
      obstacles.push({
        minx: x - r,
        maxx: x + r,
        minz: z - r,
        maxz: z + r,
      })
    }

    function randInRing(minR, maxR) {
      var a = Math.random() * Math.PI * 2
      var rr = minR + Math.random() * (maxR - minR)
      return { x: Math.cos(a) * rr, z: Math.sin(a) * rr }
    }

    var i
    for (i = 0; i < treeCount; i++) {
      var p = randInRing(10, radius * 0.88)
      var bw = field.biomeAt(p.x, p.z)
      if (bw > 0.62) continue
      var h = 1.4 + Math.random() * 1.8
      var y = field.heightAt(p.x, p.z)
      if (y < -0.2) continue
      var trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1 * h, 0.16 * h, h * 0.85, 6),
        bark,
      )
      trunk.position.set(p.x, y + h * 0.42, p.z)
      trunk.castShadow = true
      group.add(trunk)
      var crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.5 * h, h * 1.05, 7),
        leaf,
      )
      crown.position.set(p.x, y + h * 1.0, p.z)
      crown.castShadow = true
      group.add(crown)
      pushObs(p.x, p.z, 0.4 * h)
    }

    for (i = 0; i < bushCount; i++) {
      p = randInRing(8, radius * 0.9)
      bw = field.biomeAt(p.x, p.z)
      if (bw > 0.7) continue
      y = field.heightAt(p.x, p.z)
      if (y < -0.15) continue
      var s = 0.45 + Math.random() * 0.55
      var bush = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), bushMat)
      bush.position.set(p.x, y + s * 0.55, p.z)
      bush.castShadow = true
      group.add(bush)
      pushObs(p.x, p.z, s * 0.7)
    }

    for (i = 0; i < rockCount; i++) {
      p = randInRing(12, radius * 0.92)
      y = field.heightAt(p.x, p.z)
      if (y < -0.3) continue
      s = 0.55 + Math.random() * 1.1
      var rock = new THREE.Mesh(
        Math.random() > 0.5
          ? new THREE.DodecahedronGeometry(s, 0)
          : new THREE.IcosahedronGeometry(s * 0.95, 0),
        rockMat,
      )
      rock.position.set(p.x, y + s * 0.45, p.z)
      rock.rotation.set(Math.random(), Math.random() * Math.PI, Math.random())
      rock.castShadow = true
      rock.receiveShadow = true
      group.add(rock)
      pushObs(p.x, p.z, s * 0.85)
    }

    for (i = 0; i < ruinCount; i++) {
      p = randInRing(16, radius * 0.86)
      bw = field.biomeAt(p.x, p.z)
      if (bw < 0.35) continue
      y = field.heightAt(p.x, p.z)
      if (y < -0.2) continue
      var hh = 1.5 + Math.random() * 2.2
      var pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, hh, 0.55), ruinMat)
      pillar.position.set(p.x, y + hh * 0.5, p.z)
      pillar.rotation.y = Math.random() * 0.5
      pillar.castShadow = true
      pillar.receiveShadow = true
      group.add(pillar)
      pushObs(p.x, p.z, 0.55)
    }

    for (i = 0; i < neonCount; i++) {
      p = randInRing(14, radius * 0.88)
      bw = field.biomeAt(p.x, p.z)
      if (bw < 0.48) continue
      y = field.heightAt(p.x, p.z)
      if (y < -0.25) continue
      var stele = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 1.8 + Math.random(), 0.12),
        Math.random() > 0.45 ? neonPanel : neonPillar,
      )
      stele.position.set(p.x, y + 1.1, p.z)
      stele.rotation.y = Math.random() * Math.PI
      stele.castShadow = true
      group.add(stele)
      pushObs(p.x, p.z, 0.4)
    }

    // Outer water ring
    var ocean = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.98, radius + 36, 96),
      new THREE.MeshStandardMaterial({
        color: 0x163848,
        roughness: 0.16,
        metalness: 0.55,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    )
    ocean.rotation.x = -Math.PI / 2
    ocean.position.y = -0.35
    group.add(ocean)

    if (scene) scene.add(group)
    return { group: group, obstacles: obstacles }
  }

  /** Named landmarks with unique silhouettes — positions in world XZ. */
  var LANDMARK_DEFS = [
    { id: 'stone-ring', name: '翡翠石圈', x: -38, z: -28, r: 7, biome: 'meadow' },
    { id: 'waterfall-cliff', name: '瀑布崖', x: -52, z: 8, r: 8, biome: 'meadow' },
    { id: 'jade-temple', name: '翡翠神殿废墟', x: -22, z: -48, r: 9, biome: 'meadow' },
    { id: 'amber-overlook', name: '琥珀观景台', x: -8, z: -62, r: 7, biome: 'meadow' },
    { id: 'moss-bridge', name: '苔桥谷', x: 12, z: -40, r: 7, biome: 'blend' },
    { id: 'twin-spires', name: '双尖岩', x: -44, z: 36, r: 7, biome: 'blend' },
    { id: 'neon-tower', name: '霓虹塔', x: 48, z: 42, r: 9, biome: 'neon' },
    { id: 'data-well', name: '数据井', x: 36, z: 18, r: 7, biome: 'neon' },
    { id: 'signal-garden', name: '信号庭', x: 58, z: -6, r: 8, biome: 'neon' },
    { id: 'chrome-gate', name: '铬门遗迹', x: 28, z: 58, r: 8, biome: 'neon' },
    { id: 'pulse-plaza', name: '脉冲广场', x: 62, z: 28, r: 8, biome: 'neon' },
    { id: 'echo-archive', name: '回声档案库', x: 18, z: 46, r: 7, biome: 'neon' },
  ]

  function buildLandmarkMesh(def, field) {
    requireThree()
    var g = new THREE.Group()
    var y = field.heightAt(def.x, def.z)
    g.position.set(def.x, y, def.z)
    var neon = def.biome === 'neon'
    var mat = new THREE.MeshStandardMaterial({
      color: neon ? 0x2a3040 : 0x8a8570,
      emissive: neon ? 0x33e8c8 : 0x000000,
      emissiveIntensity: neon ? 0.5 : 0,
      roughness: neon ? 0.35 : 0.88,
      metalness: neon ? 0.7 : 0.08,
    })
    var accent = new THREE.MeshStandardMaterial({
      color: neon ? 0x1a1028 : 0x4a7a48,
      emissive: neon ? 0xb44cff : 0x2a6a40,
      emissiveIntensity: neon ? 0.65 : 0.15,
      roughness: 0.45,
      metalness: neon ? 0.6 : 0.1,
    })

    if (def.id === 'stone-ring') {
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2
        var stone = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6 + (i % 3) * 0.3, 0.4), mat)
        stone.position.set(Math.cos(a) * 3.2, 0.9, Math.sin(a) * 3.2)
        stone.castShadow = true
        g.add(stone)
      }
    } else if (def.id === 'waterfall-cliff') {
      var cliff = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 3), mat)
      cliff.position.set(0, 2.2, 0)
      cliff.castShadow = true
      g.add(cliff)
      var fall = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 4.2),
        new THREE.MeshStandardMaterial({
          color: 0xa8d8e8,
          transparent: true,
          opacity: 0.55,
          roughness: 0.2,
          metalness: 0.3,
          side: THREE.DoubleSide,
        }),
      )
      fall.position.set(0, 1.8, 1.6)
      g.add(fall)
    } else if (def.id === 'jade-temple') {
      var base = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 5), mat)
      base.position.y = 0.3
      g.add(base)
      for (var c = 0; c < 4; c++) {
        var col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 3.2, 8), accent)
        var ang = (c / 4) * Math.PI * 2 + 0.4
        col.position.set(Math.cos(ang) * 1.8, 1.9, Math.sin(ang) * 1.8)
        col.castShadow = true
        g.add(col)
      }
      var roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.6, 4), mat)
      roof.position.y = 4.1
      roof.rotation.y = Math.PI / 4
      g.add(roof)
    } else if (def.id === 'neon-tower') {
      var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 9, 8), mat)
      shaft.position.y = 4.5
      shaft.castShadow = true
      g.add(shaft)
      var tip = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.2, 6), accent)
      tip.position.y = 10.2
      g.add(tip)
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.6, 0.12, 8, 24),
        accent,
      )
      ring.rotation.x = Math.PI / 2
      ring.position.y = 6.5
      g.add(ring)
    } else if (def.id === 'data-well') {
      var well = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 1.2, 16), mat)
      well.position.y = 0.4
      g.add(well)
      var core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.5, 2.4, 10),
        accent,
      )
      core.position.y = 1.6
      g.add(core)
    } else {
      // Generic distinctive marker: paired arches + beacon
      var left = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.4, 0.45), mat)
      left.position.set(-1.2, 1.7, 0)
      left.castShadow = true
      g.add(left)
      var right = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.4, 0.45), mat)
      right.position.set(1.2, 1.7, 0)
      right.castShadow = true
      g.add(right)
      var beam = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.35, 0.35), accent)
      beam.position.y = 3.4
      g.add(beam)
      var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), accent)
      beacon.position.y = 4.1
      g.add(beacon)
    }

    var plate = new THREE.Mesh(
      new THREE.RingGeometry(def.r * 0.55, def.r * 0.72, 32),
      new THREE.MeshBasicMaterial({
        color: neon ? 0x44f0d0 : 0xc8e070,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    plate.rotation.x = -Math.PI / 2
    plate.position.y = 0.08
    g.add(plate)
    return g
  }

  global.PocketWorldKit = {
    version: 1,
    DEFAULT_RADIUS: DEFAULT_RADIUS,
    LANDMARK_DEFS: LANDMARK_DEFS,
    createHeightField: createHeightField,
    sampleHeight: sampleHeight,
    biomeWeight: biomeWeight,
    clampToWorld: clampToWorld,
    buildTerrainMesh: buildTerrainMesh,
    placeScatter: placeScatter,
    buildLandmarkMesh: buildLandmarkMesh,
    fbm: fbm,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
