/**
 * Sepzok WebGL character kit — commercial stylized skinned humanoid (Three r128 UMD).
 * Requires THREE. No relative .glb — bones + SkinnedMesh built in JS,
 * or embedded glTF JSON via PocketWebGLCharacterEmbeds + GLTFLoader.
 * Clips: idle · walk · run · attack · hit · death
 * Variants: slim | default | heavy
 * Looks: adventurer | scout | mage | tank | runner
 * Face: sculpted cranium + eyeScale · eyeGap · eyeY · brow · nose · mouth · jaw · ear (0..1, default 0.5)
 * Qualities: low | medium | high · Sources: procedural | embedded
 * HTML: three → (GLTFLoader) → characterKit → main
 */
;(function (global) {
  var CLIP_NAMES = ['idle', 'walk', 'run', 'attack', 'hit', 'death']
  var LOOK_NAMES = ['adventurer', 'scout', 'mage', 'tank', 'runner']
  var VARIANT_NAMES = ['slim', 'default', 'heavy']
  var QUALITY_NAMES = ['low', 'medium', 'high']
  var SOURCE_NAMES = ['procedural', 'embedded']
  var FACE_KEYS = [
    'eyeScale',
    'eyeGap',
    'eyeY',
    'brow',
    'nose',
    'mouth',
    'jaw',
    'ear',
  ]

  var LOOKS = {
    adventurer: {
      shoulder: 1,
      chestDeep: 1,
      waist: 1,
      robe: 0,
      cape: 0,
      pad: 0.1,
      knee: 0,
      hood: 0,
      belt: 1,
      glove: 1,
      pantsDark: 0.42,
      bootDark: 0.22,
    },
    scout: {
      shoulder: 0.95,
      chestDeep: 0.92,
      waist: 0.9,
      robe: 0,
      cape: 1,
      pad: 0.14,
      knee: 1,
      hood: 0,
      belt: 1,
      glove: 1,
      pantsDark: 0.35,
      bootDark: 0.18,
    },
    mage: {
      shoulder: 1.05,
      chestDeep: 1.08,
      waist: 1.12,
      robe: 1,
      cape: 0,
      pad: 0.2,
      knee: 0,
      hood: 1,
      belt: 1,
      glove: 0.85,
      pantsDark: 0.5,
      bootDark: 0.28,
    },
    tank: {
      shoulder: 1.22,
      chestDeep: 1.2,
      waist: 1.15,
      robe: 0,
      cape: 0,
      pad: 0.3,
      knee: 1,
      hood: 0,
      belt: 1,
      glove: 1.15,
      pantsDark: 0.38,
      bootDark: 0.2,
      plate: 1,
    },
    runner: {
      shoulder: 0.9,
      chestDeep: 0.88,
      waist: 0.85,
      robe: 0,
      cape: 0,
      pad: 0.07,
      knee: 1,
      hood: 0,
      belt: 0.6,
      glove: 0.9,
      pantsDark: 0.3,
      bootDark: 0.16,
    },
  }

  function requireThree() {
    if (typeof THREE === 'undefined') {
      throw new Error('PocketWebGLCharacter: THREE 未加载')
    }
  }

  function makeBone(name, x, y, z) {
    var b = new THREE.Bone()
    b.name = name
    b.position.set(x || 0, y || 0, z || 0)
    return b
  }

  function hexRgb(hex) {
    return {
      r: ((hex >> 16) & 255) / 255,
      g: ((hex >> 8) & 255) / 255,
      b: (hex & 255) / 255,
    }
  }

  function mulHex(hex, k) {
    var r = Math.min(255, Math.round(((hex >> 16) & 255) * k))
    var g = Math.min(255, Math.round(((hex >> 8) & 255) * k))
    var b = Math.min(255, Math.round((hex & 255) * k))
    return (r << 16) | (g << 8) | b
  }

  function mixHex(a, b, t) {
    var ar = (a >> 16) & 255
    var ag = (a >> 8) & 255
    var ab = a & 255
    var br = (b >> 16) & 255
    var bg = (b >> 8) & 255
    var bb = b & 255
    var r = Math.round(ar + (br - ar) * t)
    var g = Math.round(ag + (bg - ag) * t)
    var bl = Math.round(ab + (bb - ab) * t)
    return (r << 16) | (g << 8) | bl
  }

  function skinPart(geo, boneA, boneB, wA) {
    var pos = geo.attributes.position
    var n = pos.count
    var skinIndex = new Float32Array(n * 4)
    var skinWeight = new Float32Array(n * 4)
    var wa = typeof wA === 'number' ? wA : 1
    var wb = 1 - wa
    for (var i = 0; i < n; i++) {
      skinIndex[i * 4] = boneA
      skinIndex[i * 4 + 1] = boneB != null ? boneB : 0
      skinWeight[i * 4] = wa
      skinWeight[i * 4 + 1] = boneB != null ? wb : 0
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4))
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4))
    return geo
  }

  function paint(geo, hex) {
    var n = geo.attributes.position.count
    var col = new Float32Array(n * 3)
    var c = hexRgb(hex)
    for (var i = 0; i < n; i++) {
      col[i * 3] = c.r
      col[i * 3 + 1] = c.g
      col[i * 3 + 2] = c.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return geo
  }

  var _geoQ = { radial: 8, sphereW: 10, sphereH: 8, face: 1, headW: 16, headH: 14 }

  function appendCyl(parts, ox, oy, oz, rTop, rBot, h, rs, boneA, boneB, wA, hex) {
    var g = new THREE.CylinderGeometry(
      rTop,
      rBot,
      h,
      rs || _geoQ.radial,
      1,
    )
    g.translate(ox, oy, oz)
    skinPart(g, boneA, boneB, wA)
    paint(g, hex)
    parts.push(g)
  }

  function appendSphere(parts, ox, oy, oz, r, ws, hs, boneA, boneB, wA, hex) {
    var g = new THREE.SphereGeometry(
      r,
      ws || _geoQ.sphereW,
      hs || _geoQ.sphereH,
    )
    g.translate(ox, oy, oz)
    skinPart(g, boneA, boneB, wA)
    paint(g, hex)
    parts.push(g)
  }

  function appendBox(parts, ox, oy, oz, sx, sy, sz, boneA, boneB, wA, hex) {
    var g = new THREE.BoxGeometry(sx, sy, sz, 1, 1, 1)
    g.translate(ox, oy, oz)
    skinPart(g, boneA, boneB, wA)
    paint(g, hex)
    parts.push(g)
  }

  function appendJoint(parts, ox, oy, oz, r, boneA, boneB, wA, hex) {
    appendSphere(
      parts,
      ox,
      oy,
      oz,
      r,
      _geoQ.sphereW,
      _geoQ.sphereH,
      boneA,
      boneB,
      wA,
      hex,
    )
  }

  function mergeGeometries(parts) {
    var pos = []
    var nor = []
    var uv = []
    var color = []
    var skinIndex = []
    var skinWeight = []
    var idx = []
    var base = 0
    for (var p = 0; p < parts.length; p++) {
      var g = parts[p]
      var pa = g.attributes.position
      var na = g.attributes.normal
      var ua = g.attributes.uv
      var ca = g.attributes.color
      var si = g.attributes.skinIndex
      var sw = g.attributes.skinWeight
      for (var i = 0; i < pa.count; i++) {
        pos.push(pa.getX(i), pa.getY(i), pa.getZ(i))
        nor.push(na.getX(i), na.getY(i), na.getZ(i))
        if (ua) uv.push(ua.getX(i), ua.getY(i))
        else uv.push(0, 0)
        if (ca) color.push(ca.getX(i), ca.getY(i), ca.getZ(i))
        else color.push(1, 1, 1)
        skinIndex.push(si.getX(i), si.getY(i), si.getZ(i), si.getW(i))
        skinWeight.push(sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i))
      }
      var index = g.index
      if (index) {
        for (var j = 0; j < index.count; j++) idx.push(index.getX(j) + base)
      }
      base += pa.count
      g.dispose()
    }
    var out = new THREE.BufferGeometry()
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
    out.setAttribute('skinIndex', new THREE.Float32BufferAttribute(skinIndex, 4))
    out.setAttribute(
      'skinWeight',
      new THREE.Float32BufferAttribute(skinWeight, 4),
    )
    out.setIndex(idx)
    return out
  }

  /** Soft cavity AO so stacked primitives read as one sculpted body. */
  function applyVertexAO(geo) {
    var pos = geo.attributes.position
    var nor = geo.attributes.normal
    var col = geo.attributes.color
    if (!pos || !nor || !col) return geo
    for (var i = 0; i < pos.count; i++) {
      var ny = nor.getY(i)
      var y = pos.getY(i)
      var ao = 0.62 + 0.28 * Math.max(0, ny) + 0.12 * Math.min(1, y / 1.65)
      ao = Math.min(1, Math.max(0.48, ao))
      col.setXYZ(i, col.getX(i) * ao, col.getY(i) * ao, col.getZ(i) * ao)
    }
    col.needsUpdate = true
    return geo
  }

  function addSolidOutline(mesh, amt) {
    var g = mesh.geometry.clone()
    var pos = g.attributes.position
    var nor = g.attributes.normal
    var a = amt == null ? 0.012 : amt
    var i
    for (i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        pos.getX(i) + nor.getX(i) * a,
        pos.getY(i) + nor.getY(i) * a,
        pos.getZ(i) + nor.getZ(i) * a,
      )
    }
    var outline = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        color: 0x161310,
        side: THREE.BackSide,
      }),
    )
    outline.name = 'CraniumOutline'
    mesh.add(outline)
    return outline
  }

  function addSkinnedOutline(mesh, skeleton, root) {
    var g = mesh.geometry.clone()
    var pos = g.attributes.position
    var nor = g.attributes.normal
    var amt = 0.02
    for (var i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        pos.getX(i) + nor.getX(i) * amt,
        pos.getY(i) + nor.getY(i) * amt,
        pos.getZ(i) + nor.getZ(i) * amt,
      )
    }
    pos.needsUpdate = true
    var mat = new THREE.MeshBasicMaterial({
      color: 0x161310,
      side: THREE.BackSide,
      skinning: true,
    })
    var outline = new THREE.SkinnedMesh(g, mat)
    outline.name = 'HeroOutline'
    outline.bind(skeleton)
    outline.castShadow = false
    outline.receiveShadow = false
    root.add(outline)
    return outline
  }

  var BONE_ORDER = [
    'Hips',
    'Spine',
    'Chest',
    'Neck',
    'Head',
    'L_UpLeg',
    'L_Leg',
    'L_Foot',
    'R_UpLeg',
    'R_Leg',
    'R_Foot',
    'L_Arm',
    'L_ForeArm',
    'L_Hand',
    'R_Arm',
    'R_ForeArm',
    'R_Hand',
  ]

  function findNamedBone(root, name) {
    var found = null
    root.traverse(function (ch) {
      if (!found && ch.isBone && ch.name === name) found = ch
    })
    return found
  }

  function orderedBonesFrom(root) {
    var out = []
    for (var i = 0; i < BONE_ORDER.length; i++) {
      var b = findNamedBone(root, BONE_ORDER[i])
      if (!b) {
        throw new Error(
          'PocketWebGLCharacter: 缺骨骼「' + BONE_ORDER[i] + '」',
        )
      }
      out.push(b)
    }
    return out
  }

  function heroPalette(look, color, accent, skinOverride) {
    var skinHex = skinOverride != null ? skinOverride : 0xe8c4a8
    var cloth = color
    var pants = mixHex(mulHex(color, look.cfg.pantsDark + 0.2), 0x2a3340, 0.35)
    var boots = mixHex(0x1e2430, color, look.cfg.bootDark)
    return {
      skin: skinHex,
      cloth: cloth,
      pants: pants,
      boots: boots,
      glove: mixHex(skinHex, color, 0.35),
      accent: accent,
    }
  }

  function attachHeroDressing(bones, vs, look, palette, face) {
    if (_geoQ.face) addFace(bones[4], vs, palette.skin, look, face)
    addGear(bones, vs, look, palette)
  }

  function resolveLook(look) {
    var id = look || 'adventurer'
    if (!LOOKS[id]) {
      throw new Error(
        'PocketWebGLCharacter: 未知 look「' +
          id +
          '」。可用：' +
          LOOK_NAMES.join(' | '),
      )
    }
    return { id: id, cfg: LOOKS[id] }
  }

  function resolveFace(face) {
    var src = face || {}
    var out = {}
    for (var i = 0; i < FACE_KEYS.length; i++) {
      var k = FACE_KEYS[i]
      var v = src[k]
      if (v == null) {
        out[k] = 0.5
        continue
      }
      v = Number(v)
      if (!(v >= 0 && v <= 1)) {
        throw new Error(
          'PocketWebGLCharacter: face.' + k + ' 须在 0..1',
        )
      }
      out[k] = v
    }
    return out
  }

  function resolveQuality(quality) {
    var q = quality || 'medium'
    if (QUALITY_NAMES.indexOf(q) < 0) {
      throw new Error(
        'PocketWebGLCharacter: 未知 quality「' +
          q +
          '」。可用：' +
          QUALITY_NAMES.join(' | '),
      )
    }
    return q
  }

  function resolveSource(source) {
    var s = source || 'procedural'
    if (SOURCE_NAMES.indexOf(s) < 0) {
      throw new Error(
        'PocketWebGLCharacter: 未知 source「' +
          s +
          '」。可用：' +
          SOURCE_NAMES.join(' | '),
      )
    }
    return s
  }

  /** Radial / sphere segments by quality (medium = shipping baseline). */
  function qualityGeo(quality) {
    if (quality === 'low') {
      return { radial: 7, sphereW: 9, sphereH: 7, face: 1, headW: 12, headH: 10 }
    }
    if (quality === 'high') {
      return { radial: 16, sphereW: 18, sphereH: 14, face: 1, headW: 22, headH: 18 }
    }
    return { radial: 11, sphereW: 13, sphereH: 11, face: 1, headW: 16, headH: 14 }
  }

  function variantScale(variant) {
    var v = variant || 'default'
    if (v === 'slim') {
      return {
        w: 0.82,
        h: 1.08,
        d: 0.88,
        mass: 0.85,
        shoulder: 0.88,
        waist: 0.78,
        leg: 0.82,
        head: 1.06,
        arm: 0.88,
      }
    }
    if (v === 'heavy') {
      return {
        w: 1.22,
        h: 0.96,
        d: 1.18,
        mass: 1.28,
        shoulder: 1.35,
        waist: 1.28,
        leg: 1.25,
        head: 0.94,
        arm: 1.2,
      }
    }
    if (v !== 'default') {
      throw new Error(
        'PocketWebGLCharacter: 未知 variant「' +
          v +
          '」。可用：slim | default | heavy',
      )
    }
    return {
      w: 1,
      h: 1,
      d: 1,
      mass: 1,
      shoulder: 1,
      waist: 1,
      leg: 1,
      head: 1,
      arm: 1,
    }
  }

  function matStd(opts) {
    return new THREE.MeshStandardMaterial(opts)
  }

  function disposeFaceGroup(group) {
    if (!group) return
    group.traverse(function (ch) {
      if (ch.geometry) ch.geometry.dispose()
    })
  }

  function clamp01(t) {
    return t < 0 ? 0 : t > 1 ? 1 : t
  }

  /**
   * Displace a sphere into a stylized cranium (vault, brow, sockets, jaw).
   * face keys 0..1; 0.5 is the rest hero face.
   */
  function sculptCranium(geo, face) {
    var f = face || resolveFace(null)
    var pos = geo.attributes.position
    var jaw = f.jaw
    var nose = f.nose
    var eyeGap = f.eyeGap
    var eyeY = f.eyeY
    var i
    for (i = 0; i < pos.count; i++) {
      var x = pos.getX(i)
      var y = pos.getY(i)
      var z = pos.getZ(i)
      var r0 = Math.sqrt(x * x + y * y + z * z) || 1
      var nx = x / r0
      var ny = y / r0
      var nz = z / r0
      // Egg vault + flatter face plane (not a ball)
      var sx = 0.9
      var sy = 1.08
      var sz = nz > 0.18 ? 0.86 : 0.94
      var rMul = 1

      var browBand = ny - 0.2
      if (nz > 0.12 && browBand > -0.14 && browBand < 0.12 && Math.abs(nx) < 0.7) {
        sz *= 1.07
        rMul *= 1.02
      }

      var sockX = 0.3 + (eyeGap - 0.5) * 0.1
      var sockY = 0.08 + (eyeY - 0.5) * 0.12
      var side
      for (side = -1; side <= 1; side += 2) {
        var dx = nx - side * sockX
        var dy = ny - sockY
        var dz = nz - 0.58
        var d2 = dx * dx * 1.2 + dy * dy * 1.7 + dz * dz
        if (d2 < 0.13 && nz > 0.16) {
          var fall = 1 - d2 / 0.13
          rMul *= 1 - 0.15 * fall * fall
        }
      }

      // Cheeks
      if (ny > -0.1 && ny < 0.24 && Math.abs(nx) > 0.36 && nz > 0.02) {
        rMul *= 1.045
      }

      // Jaw taper (0 pointed, 1 wide)
      if (ny < -0.06) {
        var t = clamp01((-0.06 - ny) / 0.78)
        sx *= 1 - t * (0.36 - jaw * 0.2)
        sy *= 1 + t * (0.08 + jaw * 0.07)
        if (nz > -0.12) sz *= 1 + t * (0.08 + (1 - jaw) * 0.05)
      }

      if (ny < -0.48 && Math.abs(nx) < 0.26 && nz > 0) {
        rMul *= 1.05 + (1 - jaw) * 0.04
      }

      // Nose bridge on the skull
      if (nz > 0.32 && Math.abs(nx) < 0.11 && ny > -0.06 && ny < 0.26) {
        rMul *= 1.03 + nose * 0.045
        sz *= 1.05
      }

      // Mouth shelf
      if (nz > 0.38 && ny < -0.14 && ny > -0.4 && Math.abs(nx) < 0.2) {
        rMul *= 0.95
      }

      if (Math.abs(nx) > 0.7 && Math.abs(ny) < 0.22 && nz > -0.2) {
        rMul *= 0.94
      }

      if (nz < -0.55) sz *= 0.96

      pos.setXYZ(i, nx * r0 * sx * rMul, ny * r0 * sy * rMul, nz * r0 * sz * rMul)
    }
    geo.computeVertexNormals()
    return geo
  }

  function makeNoseGeometry(s) {
    var pts = [
      new THREE.Vector2(0.0028 * s, 0.038 * s),
      new THREE.Vector2(0.0065 * s, 0.02 * s),
      new THREE.Vector2(0.012 * s, 0.006 * s),
      new THREE.Vector2(0.016 * s, -0.004 * s),
      new THREE.Vector2(0.013 * s, -0.012 * s),
      new THREE.Vector2(0.004 * s, -0.016 * s),
    ]
    return new THREE.LatheGeometry(pts, 8)
  }

  function makeEarGeometry(s) {
    var pts = [
      new THREE.Vector2(0.002 * s, -0.03 * s),
      new THREE.Vector2(0.015 * s, -0.024 * s),
      new THREE.Vector2(0.022 * s, -0.004 * s),
      new THREE.Vector2(0.02 * s, 0.014 * s),
      new THREE.Vector2(0.012 * s, 0.032 * s),
      new THREE.Vector2(0.003 * s, 0.028 * s),
    ]
    return new THREE.LatheGeometry(pts, 8)
  }

  function addFace(headBone, vs, skinHex, look, face) {
    var f = face || resolveFace(null)
    var faceG = new THREE.Group()
    faceG.name = 'Face'
    var irisHex =
      look.id === 'mage'
        ? 0x6a4a9a
        : look.id === 'scout'
          ? 0x3a6b48
          : look.id === 'tank'
            ? 0x4a4038
            : look.id === 'runner'
              ? 0x6a4a28
              : 0x3d5a80
    var whiteMat = matStd({ color: 0xf7f4ee, roughness: 0.35 })
    var irisMat = matStd({ color: irisHex, roughness: 0.25, metalness: 0.08 })
    var pupilMat = matStd({ color: 0x141820, roughness: 0.3 })
    var hiMat = matStd({
      color: 0xffffff,
      roughness: 0.2,
      emissive: 0xffffff,
      emissiveIntensity: 0.12,
    })
    var browMat = matStd({
      color: look.id === 'mage' ? 0x4a3a68 : 0x2c241c,
      roughness: 0.75,
    })
    var mouthMat = matStd({ color: 0xc47a6a, roughness: 0.5 })
    var skinMat = matStd({ color: mulHex(skinHex, 0.94), roughness: 0.62 })
    var lidMat = matStd({ color: mulHex(skinHex, 0.88), roughness: 0.58 })
    var lipMat = matStd({ color: mixHex(skinHex, 0xc47a6a, 0.55), roughness: 0.48 })
    var earMat = matStd({ color: mulHex(skinHex, 0.9), roughness: 0.64 })
    var earInMat = matStd({ color: mulHex(skinHex, 0.72), roughness: 0.55 })
    var headR = 0.132 * vs.head * vs.w
    var cranium = sculptCranium(
      new THREE.SphereGeometry(
        headR,
        _geoQ.headW || 16,
        _geoQ.headH || 14,
      ),
      f,
    )
    var skull = new THREE.Mesh(cranium, skinMat)
    skull.name = 'Cranium'
    faceG.add(skull)
    addSolidOutline(skull, 0.011)
    var hs = headR * 0.84
    var eyeS = 0.72 + f.eyeScale * 0.56
    var gap = 0.036 + f.eyeGap * 0.032
    var eyeY = 0.01 + (f.eyeY - 0.5) * 0.03
    var browY = 0.042 + (f.brow - 0.5) * 0.024
    var browTilt =
      (look.id === 'tank' ? -0.22 : -0.1) + (f.brow - 0.5) * 0.28
    var noseS = 0.72 + f.nose * 0.7
    var mouthS = 0.72 + f.mouth * 0.7
    var earS = 0.7 + f.ear * 0.6
    var eyeSeg = _geoQ.headW >= 18 ? 10 : 8
    ;[-1, 1].forEach(function (side) {
      var white = new THREE.Mesh(
        new THREE.SphereGeometry(0.03 * vs.head, eyeSeg, 6),
        whiteMat,
      )
      white.position.set(side * gap, eyeY * vs.h, hs - 0.006)
      white.scale.set(1.12 * eyeS, 0.78 * eyeS, 0.42)
      faceG.add(white)
      var iris = new THREE.Mesh(
        new THREE.SphereGeometry(0.016 * vs.head, eyeSeg, 6),
        irisMat,
      )
      iris.position.set(side * gap, eyeY * vs.h - 0.001, hs + 0.006)
      iris.scale.set(0.95 * eyeS, 0.95 * eyeS, 0.42)
      faceG.add(iris)
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.012 * vs.head * eyeS, 0.0018, 5, 10),
        pupilMat,
      )
      ring.position.set(side * gap, eyeY * vs.h - 0.001, hs + 0.012)
      faceG.add(ring)
      var pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.008 * vs.head, 6, 5),
        pupilMat,
      )
      pupil.position.set(side * gap, eyeY * vs.h - 0.001, hs + 0.014)
      pupil.scale.setScalar(eyeS)
      faceG.add(pupil)
      var spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.0045 * vs.head, 5, 4),
        hiMat,
      )
      spark.position.set(
        side * (gap - 0.005),
        eyeY * vs.h + 0.006,
        hs + 0.02,
      )
      faceG.add(spark)
      var lid = new THREE.Mesh(
        new THREE.SphereGeometry(
          0.032 * vs.head,
          eyeSeg,
          6,
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.46,
        ),
        lidMat,
      )
      lid.position.set(side * gap, eyeY * vs.h + 0.004, hs - 0.002)
      lid.scale.set(1.14 * eyeS, 0.62 * eyeS, 0.5)
      lid.rotation.x = 0.18
      faceG.add(lid)
      var brow = new THREE.Mesh(
        new THREE.TorusGeometry(
          0.026 * vs.w * eyeS,
          0.0048 * vs.h,
          5,
          8,
          Math.PI * 0.72,
        ),
        browMat,
      )
      brow.position.set(side * gap, browY * vs.h, hs + 0.004)
      brow.rotation.x = 1.15
      brow.rotation.z = side * browTilt
      brow.rotation.y = side * 0.12
      faceG.add(brow)
    })
    var upperLip = new THREE.Mesh(
      new THREE.SphereGeometry(0.02 * vs.head, 8, 6),
      lipMat,
    )
    upperLip.scale.set(1.28 * mouthS, 0.28 * (0.8 + f.mouth * 0.4), 0.48)
    upperLip.position.set(
      0,
      -0.032 * vs.h * (0.88 + f.jaw * 0.24),
      hs + 0.006,
    )
    faceG.add(upperLip)
    var lowerLip = new THREE.Mesh(
      new THREE.SphereGeometry(0.018 * vs.head, 8, 6),
      mouthMat,
    )
    lowerLip.scale.set(1.12 * mouthS, 0.34 * (0.75 + f.mouth * 0.45), 0.5)
    lowerLip.position.set(
      0,
      -0.044 * vs.h * (0.88 + f.jaw * 0.24),
      hs + 0.004,
    )
    faceG.add(lowerLip)
    var nose = new THREE.Mesh(
      makeNoseGeometry(vs.head * noseS),
      matStd({ color: mulHex(skinHex, 0.9), roughness: 0.58 }),
    )
    nose.position.set(0, 0.004 * vs.h, hs + 0.002 + f.nose * 0.01)
    faceG.add(nose)
    ;[-1, 1].forEach(function (side) {
      var ear = new THREE.Mesh(makeEarGeometry(vs.head * vs.w * earS), earMat)
      ear.position.set(side * headR * 0.92, 0.006 * vs.h, -0.012)
      ear.rotation.y = side * (Math.PI / 2 + 0.18)
      ear.rotation.z = side * 0.12
      faceG.add(ear)
      var bowl = new THREE.Mesh(
        new THREE.SphereGeometry(0.016 * vs.head * earS, 7, 5),
        earInMat,
      )
      bowl.scale.set(0.55, 0.95, 0.4)
      bowl.position.set(side * headR * 0.86, 0.01 * vs.h, -0.004)
      faceG.add(bowl)
    })
    headBone.add(faceG)
    return faceG
  }

  function addGear(bones, vs, look, palette) {
    var chest = bones[2]
    var hips = bones[0]
    var head = bones[4]
    var lLeg = bones[6]
    var rLeg = bones[9]
    var cfg = look.cfg
    var gear = []

    function accentMat(emissive) {
      return matStd({
        color: palette.accent,
        emissive: emissive ? palette.accent : 0x000000,
        emissiveIntensity: emissive ? 0.35 : 0,
        roughness: 0.35,
        metalness: 0.45,
      })
    }

    // Shoulder pads
    if (cfg.pad > 0) {
      ;[-1, 1].forEach(function (side) {
        var pad = new THREE.Mesh(
          new THREE.SphereGeometry(0.09 * vs.w * cfg.pad * 3.2, 8, 6),
          accentMat(true),
        )
        pad.scale.set(1.15, 0.7, 0.95)
        pad.position.set(
          side * 0.22 * vs.w * look.cfg.shoulder * vs.shoulder,
          0.08 * vs.h,
          0,
        )
        chest.add(pad)
        gear.push(pad)
        if (look.id === 'tank') {
          var plate = new THREE.Mesh(
            new THREE.BoxGeometry(
              0.14 * vs.w,
              0.1 * vs.h,
              0.08 * vs.d,
            ),
            matStd({
              color: mixHex(palette.cloth, 0x8899aa, 0.35),
              roughness: 0.4,
              metalness: 0.55,
            }),
          )
          plate.position.set(side * 0.28 * vs.w * vs.shoulder, 0.02, 0.02)
          chest.add(plate)
          gear.push(plate)
        }
      })
    }

    // Chest plate (tank)
    if (cfg.plate) {
      var cuirass = new THREE.Mesh(
        new THREE.BoxGeometry(
          0.34 * vs.w * vs.shoulder,
          0.28 * vs.h,
          0.18 * vs.d,
        ),
        matStd({
          color: mixHex(palette.cloth, 0xa8b4c0, 0.4),
          roughness: 0.38,
          metalness: 0.6,
        }),
      )
      cuirass.position.set(0, 0.02 * vs.h, 0.06 * vs.d)
      chest.add(cuirass)
      gear.push(cuirass)
      var emblem = new THREE.Mesh(
        new THREE.SphereGeometry(0.06 * vs.w, 10, 8),
        accentMat(true),
      )
      emblem.position.set(0, 0.02 * vs.h, 0.16 * vs.d)
      chest.add(emblem)
      gear.push(emblem)
    }

    // Belt
    if (cfg.belt) {
      var belt = new THREE.Mesh(
        new THREE.TorusGeometry(0.14 * vs.w * vs.waist, 0.025 * vs.h, 6, 16),
        accentMat(false),
      )
      belt.rotation.x = Math.PI / 2
      belt.position.set(0, 0.02 * vs.h, 0)
      hips.add(belt)
      gear.push(belt)
      var buckle = new THREE.Mesh(
        new THREE.BoxGeometry(0.06 * vs.w, 0.05 * vs.h, 0.04 * vs.d),
        accentMat(true),
      )
      buckle.position.set(0, 0.02 * vs.h, 0.15 * vs.d * vs.waist)
      hips.add(buckle)
      gear.push(buckle)
    }

    // Cape (scout)
    if (cfg.cape) {
      var cape = new THREE.Mesh(
        new THREE.BoxGeometry(0.42 * vs.w, 0.55 * vs.h, 0.04 * vs.d),
        matStd({
          color: mulHex(palette.cloth, 0.55),
          roughness: 0.75,
          metalness: 0.05,
          side: THREE.DoubleSide,
        }),
      )
      cape.position.set(0, -0.12 * vs.h, -0.14 * vs.d)
      cape.rotation.x = 0.18
      chest.add(cape)
      gear.push(cape)
    }

    // Mage robe flare + hood
    if (cfg.robe) {
      var skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.28 * vs.w * vs.waist,
          0.38 * vs.w,
          0.45 * vs.h,
          10,
          1,
          true,
        ),
        matStd({
          color: mulHex(palette.cloth, 0.75),
          roughness: 0.7,
          metalness: 0.08,
          side: THREE.DoubleSide,
        }),
      )
      skirt.position.set(0, -0.28 * vs.h, 0)
      hips.add(skirt)
      gear.push(skirt)
    }
    if (cfg.hood) {
      var hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.17 * vs.head * vs.w, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        matStd({
          color: mulHex(palette.cloth, 0.65),
          roughness: 0.72,
          metalness: 0.05,
          side: THREE.DoubleSide,
        }),
      )
      hood.position.set(0, 0.06 * vs.h, -0.02)
      hood.rotation.x = -0.15
      head.add(hood)
      gear.push(hood)
      var gem = new THREE.Mesh(
        new THREE.SphereGeometry(0.045 * vs.w, 10, 8),
        accentMat(true),
      )
      gem.position.set(0, 0.14 * vs.h, 0.1 * vs.d)
      head.add(gem)
      gear.push(gem)
    } else {
      var clasp = new THREE.Mesh(
        new THREE.SphereGeometry(0.04 * vs.w, 10, 8),
        accentMat(true),
      )
      clasp.position.set(0, 0.08 * vs.h, 0.16 * vs.d)
      chest.add(clasp)
      gear.push(clasp)
    }

    // Knee pads
    if (cfg.knee) {
      ;[lLeg, rLeg].forEach(function (leg) {
        var kp = new THREE.Mesh(
          new THREE.SphereGeometry(0.055 * vs.leg * vs.w, 8, 6),
          accentMat(false),
        )
        kp.scale.set(1.1, 0.75, 0.9)
        kp.position.set(0, -0.05 * vs.h, 0.06 * vs.d)
        leg.add(kp)
        gear.push(kp)
      })
    }

    var hairColor =
      look.id === 'mage'
        ? 0x5a4a82
        : look.id === 'tank'
          ? 0x3d4a55
          : look.id === 'scout'
            ? 0x241610
            : look.id === 'runner'
              ? 0x4a3020
              : 0x2c2218
    var hairMat = matStd({ color: hairColor, roughness: 0.72 })
    var cap = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.15 * vs.head * vs.w,
        12,
        10,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.62,
      ),
      hairMat,
    )
    cap.position.set(0, 0.035 * vs.h, -0.01)
    cap.rotation.x = 0.18
    head.add(cap)
    gear.push(cap)
    if (look.id !== 'tank' && !cfg.hood) {
      ;[-1, 1].forEach(function (side) {
        var bang = new THREE.Mesh(
          new THREE.SphereGeometry(0.055 * vs.head * vs.w, 8, 6),
          hairMat,
        )
        bang.scale.set(0.85, 0.7, 0.55)
        bang.position.set(side * 0.055 * vs.w, 0.07 * vs.h, 0.1 * vs.d)
        head.add(bang)
        gear.push(bang)
      })
    }
    if (look.id === 'scout') {
      var tail = new THREE.Mesh(
        new THREE.SphereGeometry(0.06 * vs.w, 8, 8),
        hairMat,
      )
      tail.scale.set(0.7, 1.8, 0.7)
      tail.position.set(0.08 * vs.w, -0.02 * vs.h, -0.1)
      head.add(tail)
      gear.push(tail)
    }
    if (look.id === 'mage') {
      ;[-1, 1].forEach(function (side) {
        var lock = new THREE.Mesh(
          new THREE.SphereGeometry(0.05 * vs.w, 8, 8),
          hairMat,
        )
        lock.scale.set(0.7, 1.6, 0.7)
        lock.position.set(side * 0.1 * vs.w, -0.04 * vs.h, -0.04)
        head.add(lock)
        gear.push(lock)
      })
    }

    return gear
  }

  function wireMixer(mesh, vs) {
    var mixer = new THREE.AnimationMixer(mesh)
    function qTrack(boneName, times, quats) {
      return new THREE.QuaternionKeyframeTrack(
        boneName + '.quaternion',
        times,
        quats,
      )
    }
    function pTrack(boneName, times, values) {
      return new THREE.VectorKeyframeTrack(boneName + '.position', times, values)
    }
    function ax(angle) {
      var q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(1, 0, 0),
        angle,
      )
      return [q.x, q.y, q.z, q.w]
    }
    function ay(angle) {
      var q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        angle,
      )
      return [q.x, q.y, q.z, q.w]
    }
    function az(angle) {
      var q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        angle,
      )
      return [q.x, q.y, q.z, q.w]
    }
    /** Compose Euler XYZ → quaternion array [x,y,z,w]. */
    function qEuler(x, y, z) {
      var q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(x, y, z, 'XYZ'),
      )
      return [q.x, q.y, q.z, q.w]
    }
    /** Quaternion multiply a*b (apply b then a). Inputs are [x,y,z,w]. */
    function qMul(a, b) {
      var qa = new THREE.Quaternion(a[0], a[1], a[2], a[3])
      var qb = new THREE.Quaternion(b[0], b[1], b[2], b[3])
      qa.multiply(qb)
      return [qa.x, qa.y, qa.z, qa.w]
    }
    /**
     * Arm from T-pose: hang down (az) then forward/back swing (ax).
     * sideSign: +1 left, -1 right. hang defaults ~1.25 rad.
     */
    function armHangSwing(sideSign, swingAx, hangAz, flareAz) {
      var hang = (hangAz != null ? hangAz : 1.25) * sideSign
      var flare = (flareAz != null ? flareAz : 0) * sideSign
      // XYZ: swing (ax) then hang/flare (az) — same as qMul(az(...), ax(...))
      return qEuler(swingAx, 0, hang + flare)
    }
    var hipsY = 0.9 * vs.h
    var walkT = [0, 0.2, 0.4, 0.6, 0.8]
    var runT = [0, 0.14, 0.28, 0.42, 0.55]
    var clips = {
      idle: new THREE.AnimationClip('idle', 2, [
        qTrack('Spine', [0, 1, 2], [].concat(ax(0.05), ax(-0.04), ax(0.05))),
        qTrack('Chest', [0, 1, 2], [].concat(ax(-0.04), ax(0.05), ax(-0.04))),
        qTrack('Head', [0, 1, 2], [].concat(ax(0.02), ax(-0.03), ax(0.02))),
        qTrack(
          'L_Arm',
          [0, 1, 2],
          [].concat(
            armHangSwing(1, 0.06, 1.2, 0.04),
            armHangSwing(1, -0.04, 1.28, 0.08),
            armHangSwing(1, 0.06, 1.2, 0.04),
          ),
        ),
        qTrack(
          'R_Arm',
          [0, 1, 2],
          [].concat(
            armHangSwing(-1, -0.06, 1.2, 0.04),
            armHangSwing(-1, 0.04, 1.28, 0.08),
            armHangSwing(-1, -0.06, 1.2, 0.04),
          ),
        ),
        qTrack(
          'L_ForeArm',
          [0, 1, 2],
          [].concat(ax(0.28), ax(0.34), ax(0.28)),
        ),
        qTrack(
          'R_ForeArm',
          [0, 1, 2],
          [].concat(ax(0.28), ax(0.34), ax(0.28)),
        ),
        qTrack('L_Foot', [0, 1, 2], [].concat(ax(-0.06), ax(-0.02), ax(-0.06))),
        qTrack('R_Foot', [0, 1, 2], [].concat(ax(-0.04), ax(-0.08), ax(-0.04))),
        pTrack(
          'Hips',
          [0, 1, 2],
          [0, hipsY, 0, 0, hipsY + 0.028, 0, 0, hipsY, 0],
        ),
      ]),
      walk: new THREE.AnimationClip('walk', 0.8, [
        qTrack(
          'L_UpLeg',
          walkT,
          [].concat(ax(0.58), ax(0), ax(-0.58), ax(0), ax(0.58)),
        ),
        qTrack(
          'R_UpLeg',
          walkT,
          [].concat(ax(-0.58), ax(0), ax(0.58), ax(0), ax(-0.58)),
        ),
        // Stance nearly straight; swing leg flexed (phase opp. to UpLeg extremes)
        qTrack(
          'L_Leg',
          walkT,
          [].concat(ax(0.12), ax(0.22), ax(0.55), ax(0.95), ax(0.12)),
        ),
        qTrack(
          'R_Leg',
          walkT,
          [].concat(ax(0.55), ax(0.95), ax(0.12), ax(0.22), ax(0.55)),
        ),
        qTrack(
          'L_Foot',
          walkT,
          [].concat(ax(-0.08), ax(-0.12), ax(-0.28), ax(-0.18), ax(-0.08)),
        ),
        qTrack(
          'R_Foot',
          walkT,
          [].concat(ax(-0.28), ax(-0.18), ax(-0.08), ax(-0.12), ax(-0.28)),
        ),
        qTrack(
          'L_Arm',
          walkT,
          [].concat(
            armHangSwing(1, -0.45, 1.22, 0.06),
            armHangSwing(1, 0, 1.25, 0.04),
            armHangSwing(1, 0.45, 1.22, 0.06),
            armHangSwing(1, 0, 1.25, 0.04),
            armHangSwing(1, -0.45, 1.22, 0.06),
          ),
        ),
        qTrack(
          'R_Arm',
          walkT,
          [].concat(
            armHangSwing(-1, 0.45, 1.22, 0.06),
            armHangSwing(-1, 0, 1.25, 0.04),
            armHangSwing(-1, -0.45, 1.22, 0.06),
            armHangSwing(-1, 0, 1.25, 0.04),
            armHangSwing(-1, 0.45, 1.22, 0.06),
          ),
        ),
        // Elbow slightly more bent when that arm swings forward
        qTrack(
          'L_ForeArm',
          walkT,
          [].concat(ax(0.7), ax(0.45), ax(0.3), ax(0.45), ax(0.7)),
        ),
        qTrack(
          'R_ForeArm',
          walkT,
          [].concat(ax(0.3), ax(0.45), ax(0.7), ax(0.45), ax(0.3)),
        ),
        pTrack(
          'Hips',
          walkT,
          [
            0, hipsY, 0,
            0, hipsY + 0.022, 0,
            0, hipsY, 0,
            0, hipsY + 0.022, 0,
            0, hipsY, 0,
          ],
        ),
      ]),
      run: new THREE.AnimationClip('run', 0.55, [
        qTrack(
          'Spine',
          runT,
          [].concat(ax(0.18), ax(0.22), ax(0.18), ax(0.22), ax(0.18)),
        ),
        qTrack(
          'Chest',
          runT,
          [].concat(ax(0.1), ax(0.14), ax(0.1), ax(0.14), ax(0.1)),
        ),
        qTrack(
          'L_UpLeg',
          runT,
          [].concat(ax(1.0), ax(0.12), ax(-1.0), ax(0.12), ax(1.0)),
        ),
        qTrack(
          'R_UpLeg',
          runT,
          [].concat(ax(-1.0), ax(0.12), ax(1.0), ax(0.12), ax(-1.0)),
        ),
        qTrack(
          'L_Leg',
          runT,
          [].concat(ax(0.2), ax(0.35), ax(0.85), ax(1.15), ax(0.2)),
        ),
        qTrack(
          'R_Leg',
          runT,
          [].concat(ax(0.85), ax(1.15), ax(0.2), ax(0.35), ax(0.85)),
        ),
        qTrack(
          'L_Foot',
          runT,
          [].concat(ax(-0.12), ax(-0.2), ax(-0.4), ax(-0.22), ax(-0.12)),
        ),
        qTrack(
          'R_Foot',
          runT,
          [].concat(ax(-0.4), ax(-0.22), ax(-0.12), ax(-0.2), ax(-0.4)),
        ),
        qTrack(
          'L_Arm',
          runT,
          [].concat(
            armHangSwing(1, -0.85, 1.15, 0.08),
            armHangSwing(1, 0, 1.2, 0.05),
            armHangSwing(1, 0.85, 1.15, 0.08),
            armHangSwing(1, 0, 1.2, 0.05),
            armHangSwing(1, -0.85, 1.15, 0.08),
          ),
        ),
        qTrack(
          'R_Arm',
          runT,
          [].concat(
            armHangSwing(-1, 0.85, 1.15, 0.08),
            armHangSwing(-1, 0, 1.2, 0.05),
            armHangSwing(-1, -0.85, 1.15, 0.08),
            armHangSwing(-1, 0, 1.2, 0.05),
            armHangSwing(-1, 0.85, 1.15, 0.08),
          ),
        ),
        qTrack(
          'L_ForeArm',
          runT,
          [].concat(ax(0.95), ax(0.55), ax(0.35), ax(0.55), ax(0.95)),
        ),
        qTrack(
          'R_ForeArm',
          runT,
          [].concat(ax(0.35), ax(0.55), ax(0.95), ax(0.55), ax(0.35)),
        ),
        pTrack(
          'Hips',
          runT,
          [
            0, hipsY, 0,
            0, hipsY + 0.04, 0,
            0, hipsY, 0,
            0, hipsY + 0.04, 0,
            0, hipsY, 0,
          ],
        ),
      ]),
      attack: new THREE.AnimationClip('attack', 0.55, [
        qTrack(
          'R_Arm',
          [0, 0.12, 0.28, 0.55],
          [].concat(
            armHangSwing(-1, -0.2, 1.15, 0.05),
            qMul(az(-0.55), ax(-1.65)),
            armHangSwing(-1, -0.35, 1.05, 0.1),
            armHangSwing(-1, -0.1, 1.2, 0.05),
          ),
        ),
        qTrack(
          'R_ForeArm',
          [0, 0.12, 0.28, 0.55],
          [].concat(ax(0.45), ax(1.05), ax(0.35), ax(0.3)),
        ),
        qTrack(
          'L_Arm',
          [0, 0.12, 0.28, 0.55],
          [].concat(
            armHangSwing(1, 0.1, 1.25, 0.06),
            armHangSwing(1, 0.25, 1.2, 0.1),
            armHangSwing(1, 0.15, 1.22, 0.08),
            armHangSwing(1, 0.08, 1.25, 0.05),
          ),
        ),
        qTrack(
          'L_ForeArm',
          [0, 0.12, 0.28, 0.55],
          [].concat(ax(0.35), ax(0.55), ax(0.4), ax(0.3)),
        ),
        qTrack(
          'Spine',
          [0, 0.12, 0.28, 0.55],
          [].concat(ay(0), ay(-0.38), ay(0.28), ay(0)),
        ),
      ]),
      hit: new THREE.AnimationClip('hit', 0.4, [
        qTrack(
          'Spine',
          [0, 0.1, 0.25, 0.4],
          [].concat(ax(0), ax(-0.38), ax(-0.16), ax(0)),
        ),
        qTrack(
          'Head',
          [0, 0.1, 0.25, 0.4],
          [].concat(ax(0), ax(-0.45), ax(-0.18), ax(0)),
        ),
        qTrack(
          'L_Arm',
          [0, 0.1, 0.25, 0.4],
          [].concat(
            armHangSwing(1, 0.05, 1.22, 0.05),
            armHangSwing(1, -0.35, 1.05, 0.2),
            armHangSwing(1, -0.15, 1.15, 0.12),
            armHangSwing(1, 0.05, 1.22, 0.05),
          ),
        ),
        qTrack(
          'R_Arm',
          [0, 0.1, 0.25, 0.4],
          [].concat(
            armHangSwing(-1, -0.05, 1.22, 0.05),
            armHangSwing(-1, 0.35, 1.05, 0.2),
            armHangSwing(-1, 0.15, 1.15, 0.12),
            armHangSwing(-1, -0.05, 1.22, 0.05),
          ),
        ),
        qTrack(
          'L_ForeArm',
          [0, 0.1, 0.25, 0.4],
          [].concat(ax(0.3), ax(0.75), ax(0.5), ax(0.3)),
        ),
        qTrack(
          'R_ForeArm',
          [0, 0.1, 0.25, 0.4],
          [].concat(ax(0.3), ax(0.75), ax(0.5), ax(0.3)),
        ),
      ]),
      death: new THREE.AnimationClip('death', 1.1, [
        qTrack(
          'Spine',
          [0, 0.35, 0.7, 1.1],
          [].concat(ax(0), ax(0.65), ax(1.15), ax(1.4)),
        ),
        qTrack(
          'L_Arm',
          [0, 0.35, 0.7, 1.1],
          [].concat(
            armHangSwing(1, 0.05, 1.22, 0.05),
            armHangSwing(1, 0.4, 1.35, 0.15),
            armHangSwing(1, 0.55, 1.45, 0.25),
            armHangSwing(1, 0.65, 1.5, 0.3),
          ),
        ),
        qTrack(
          'R_Arm',
          [0, 0.35, 0.7, 1.1],
          [].concat(
            armHangSwing(-1, -0.05, 1.22, 0.05),
            armHangSwing(-1, -0.4, 1.35, 0.15),
            armHangSwing(-1, -0.55, 1.45, 0.25),
            armHangSwing(-1, -0.65, 1.5, 0.3),
          ),
        ),
        qTrack(
          'L_ForeArm',
          [0, 0.35, 0.7, 1.1],
          [].concat(ax(0.3), ax(0.2), ax(0.1), ax(0.05)),
        ),
        qTrack(
          'R_ForeArm',
          [0, 0.35, 0.7, 1.1],
          [].concat(ax(0.3), ax(0.2), ax(0.1), ax(0.05)),
        ),
        pTrack(
          'Hips',
          [0, 0.5, 1.1],
          [0, hipsY, 0, 0, hipsY * 0.45, 0.15, 0, 0.12 * vs.h, 0.35],
        ),
      ]),
    }
    var actions = {}
    for (var i = 0; i < CLIP_NAMES.length; i++) {
      var name = CLIP_NAMES[i]
      actions[name] = mixer.clipAction(clips[name])
      actions[name].enabled = true
      actions[name].setEffectiveWeight(0)
    }
    actions.idle.play()
    actions.idle.setEffectiveWeight(1)
    actions.idle.setLoop(THREE.LoopRepeat, Infinity)
    actions.walk.play()
    actions.walk.setLoop(THREE.LoopRepeat, Infinity)
    actions.run.play()
    actions.run.setLoop(THREE.LoopRepeat, Infinity)
    actions.attack.setLoop(THREE.LoopOnce, 1)
    actions.attack.clampWhenFinished = true
    actions.hit.setLoop(THREE.LoopOnce, 1)
    actions.hit.clampWhenFinished = true
    actions.death.setLoop(THREE.LoopOnce, 1)
    actions.death.clampWhenFinished = true
    var current = 'idle'
    var moving = false
    function fadeTo(name, duration) {
      if (!actions[name]) {
        throw new Error(
          'PocketWebGLCharacter: 未知 clip「' +
            name +
            '」。可用：' +
            CLIP_NAMES.join(', '),
        )
      }
      var dur = typeof duration === 'number' ? duration : 0.18
      for (var k in actions) {
        if (!Object.prototype.hasOwnProperty.call(actions, k)) continue
        if (k === name) continue
        actions[k].fadeOut(dur)
      }
      actions[name].reset()
      actions[name].fadeIn(dur)
      actions[name].play()
      actions[name].setEffectiveWeight(1)
      current = name
    }
    return {
      mixer: mixer,
      actions: actions,
      clips: clips,
      fadeTo: fadeTo,
      getCurrent: function () {
        return current
      },
      setCurrent: function (c) {
        current = c
      },
      isMoving: function () {
        return moving
      },
      setMovingFlag: function (v) {
        moving = v
      },
    }
  }

  function findSkinnedMesh(root) {
    var found = null
    root.traverse(function (ch) {
      if (!found && ch.isSkinnedMesh) found = ch
    })
    return found
  }

  /**
   * Parse embedded glTF asynchronously. Never treat GLTFLoader.parse as sync.
   * @returns {Promise<object>}
   */
  function createHeroFromEmbedAsync(o, quality, look, vs, color, accent) {
    if (typeof THREE.GLTFLoader !== 'function') {
      return Promise.reject(
        new Error(
          'PocketWebGLCharacter: embedded 需要 THREE.GLTFLoader（character-kit 包应已内联；HTML：three → characterKit → main）',
        ),
      )
    }
    var pack =
      global.PocketWebGLCharacterEmbeds &&
      global.PocketWebGLCharacterEmbeds[quality]
    if (!pack) {
      return Promise.reject(
        new Error(
          'PocketWebGLCharacter: 缺少 embedded 载荷「' +
            quality +
            '」（需 characterEmbeds）',
        ),
      )
    }
    return new Promise(function (resolve, reject) {
      var root = new THREE.Group()
      root.name = 'HeroRoot'
      root.userData.variant = o.variant || 'default'
      root.userData.look = look.id
      root.userData.quality = quality
      root.userData.source = 'embedded'
      var loader = new THREE.GLTFLoader()
      loader.parse(
        JSON.stringify(pack),
        '',
        function (gltf) {
          try {
            var scene = gltf.scene
            var skinned = findSkinnedMesh(scene)
            if (!skinned) {
              throw new Error(
                'PocketWebGLCharacter: embedded glTF 无 SkinnedMesh',
              )
            }
            scene.traverse(function (ch) {
              if (ch.isMesh) {
                ch.castShadow = true
                ch.receiveShadow = true
                if (ch.material) {
                  ch.material.vertexColors = true
                  ch.material.skinning = true
                  ch.material.color = new THREE.Color(1, 1, 1)
                  ch.material.roughness = 0.48
                  ch.material.metalness = 0.12
                  ch.material.needsUpdate = true
                }
              }
            })
            root.add(scene)
            var bones = orderedBonesFrom(scene)
            if (skinned.skeleton) {
              addSkinnedOutline(skinned, skinned.skeleton, root)
            }
            var palette = heroPalette(look, color, accent, o.skin)
            var face = resolveFace(o.face)
            attachHeroDressing(bones, vs, look, palette, face)
            root.scale.set(vs.w, vs.h, vs.d)
            var wired = wireMixer(skinned, variantScale('default'))
            resolve(
              finishHero(
                o,
                look,
                quality,
                'embedded',
                root,
                skinned,
                wired,
                vs,
                palette,
                bones,
                face,
              ),
            )
          } catch (e) {
            reject(e instanceof Error ? e : new Error(String(e)))
          }
        },
        function (e) {
          reject(
            new Error(
              'PocketWebGLCharacter: embedded 解析失败：' +
                (e && e.message ? e.message : String(e)),
            ),
          )
        },
      )
    })
  }

  function finishHero(
    o,
    look,
    quality,
    source,
    root,
    mesh,
    wired,
    vs,
    palette,
    bones,
    faceState,
  ) {
    var current = 'idle'
    var moving = false
    var face = resolveFace(faceState)
    function setClip(name) {
      wired.fadeTo(name, 0.15)
      current = name
      if (name === 'walk' || name === 'run') moving = true
      else moving = false
    }
    function setMoving(on) {
      moving = !!on
      if (current === 'attack' || current === 'hit' || current === 'death') {
        return
      }
      if (moving) wired.fadeTo(current === 'run' ? 'run' : 'walk', 0.12)
      else wired.fadeTo('idle', 0.15)
      current = wired.getCurrent()
    }
    function getFace() {
      var out = {}
      for (var i = 0; i < FACE_KEYS.length; i++) {
        out[FACE_KEYS[i]] = face[FACE_KEYS[i]]
      }
      return out
    }
    function applyFace(next) {
      var head = bones[4]
      var old = head.getObjectByName('Face')
      if (old) {
        head.remove(old)
        disposeFaceGroup(old)
      }
      if (_geoQ.face) addFace(head, vs, palette.skin, look, next)
    }
    function setFace(partial) {
      var merged = {}
      var i
      for (i = 0; i < FACE_KEYS.length; i++) {
        merged[FACE_KEYS[i]] = face[FACE_KEYS[i]]
      }
      if (partial) {
        for (i = 0; i < FACE_KEYS.length; i++) {
          var k = FACE_KEYS[i]
          if (partial[k] != null) merged[k] = partial[k]
        }
      }
      face = resolveFace(merged)
      applyFace(face)
      return getFace()
    }
    return {
      root: root,
      mesh: mesh,
      mixer: wired.mixer,
      actions: wired.actions,
      clips: wired.clips,
      clipNames: CLIP_NAMES.slice(),
      variant: o.variant || 'default',
      look: look.id,
      quality: quality,
      source: source,
      play: setClip,
      setClip: setClip,
      setMoving: setMoving,
      setFace: setFace,
      getFace: getFace,
      update: function (dt) {
        wired.mixer.update(dt)
      },
      getClip: function () {
        return current
      },
    }
  }

  function resolveHeroOpts(opts) {
    requireThree()
    var o = opts || {}
    return {
      o: o,
      color: o.color != null ? o.color : 0xd8efe8,
      accent: o.accent != null ? o.accent : 0xf0b429,
      vs: variantScale(o.variant),
      look: resolveLook(o.look),
      quality: resolveQuality(o.quality),
      source: resolveSource(o.source),
      face: resolveFace(o.face),
      skin: o.skin,
    }
  }

  /**
   * Sync factory — procedural only.
   * embedded 必须用 createHeroAsync（GLTFLoader.parse 为异步）。
   * @param {{ color?: number, accent?: number, variant?: string, look?: string, quality?: string, source?: string, face?: object, skin?: number }} [opts]
   */
  function createHero(opts) {
    var r = resolveHeroOpts(opts)
    if (r.source === 'embedded') {
      throw new Error(
        'PocketWebGLCharacter: source「embedded」请用 createHeroAsync（GLTFLoader.parse 异步，禁止假同步）',
      )
    }
    _geoQ = qualityGeo(r.quality)
    return createHeroProcedural(
      r.o,
      r.quality,
      r.look,
      r.vs,
      r.color,
      r.accent,
      r.face,
      r.skin,
    )
  }

  /**
   * Async factory — procedural（立即 resolve）或 embedded（等待 glTF parse）。
   * @param {{ color?: number, accent?: number, variant?: string, look?: string, quality?: string, source?: string, face?: object, skin?: number }} [opts]
   * @returns {Promise<object>}
   */
  function createHeroAsync(opts) {
    var r = resolveHeroOpts(opts)
    _geoQ = qualityGeo(r.quality)
    if (r.source === 'embedded') {
      return createHeroFromEmbedAsync(
        r.o,
        r.quality,
        r.look,
        r.vs,
        r.color,
        r.accent,
      )
    }
    return Promise.resolve(
      createHeroProcedural(
        r.o,
        r.quality,
        r.look,
        r.vs,
        r.color,
        r.accent,
        r.face,
        r.skin,
      ),
    )
  }

  function createHeroProcedural(o, quality, look, vs, color, accent, face, skin) {
    var cfg = look.cfg
    var palette = heroPalette(look, color, accent, skin)
    var faceState = face || resolveFace(o.face)
    var skinHex = palette.skin
    var cloth = palette.cloth
    var pants = palette.pants
    var boots = palette.boots
    var glove = palette.glove

    var hips = makeBone('Hips', 0, 0.9 * vs.h, 0)
    var spine = makeBone('Spine', 0, 0.22 * vs.h, 0)
    var chest = makeBone('Chest', 0, 0.22 * vs.h, 0)
    var neck = makeBone('Neck', 0, 0.18 * vs.h, 0)
    var head = makeBone('Head', 0, 0.16 * vs.h, 0)
    var lUp = makeBone('L_UpLeg', -0.12 * vs.w * vs.waist, 0, 0)
    var lLeg = makeBone('L_Leg', 0, -0.38 * vs.h, 0)
    var lFoot = makeBone('L_Foot', 0, -0.36 * vs.h, 0.06 * vs.d)
    var rUp = makeBone('R_UpLeg', 0.12 * vs.w * vs.waist, 0, 0)
    var rLeg = makeBone('R_Leg', 0, -0.38 * vs.h, 0)
    var rFoot = makeBone('R_Foot', 0, -0.36 * vs.h, 0.06 * vs.d)
    var armSpread = 0.3 * vs.w * vs.shoulder * cfg.shoulder
    var lArm = makeBone('L_Arm', -armSpread, 0.12 * vs.h, 0)
    var lFore = makeBone('L_ForeArm', -0.26 * vs.w * vs.arm, 0, 0)
    var lHand = makeBone('L_Hand', -0.2 * vs.w * vs.arm, 0, 0)
    var rArm = makeBone('R_Arm', armSpread, 0.12 * vs.h, 0)
    var rFore = makeBone('R_ForeArm', 0.26 * vs.w * vs.arm, 0, 0)
    var rHand = makeBone('R_Hand', 0.2 * vs.w * vs.arm, 0, 0)

    hips.add(spine)
    spine.add(chest)
    chest.add(neck)
    neck.add(head)
    hips.add(lUp)
    lUp.add(lLeg)
    lLeg.add(lFoot)
    hips.add(rUp)
    rUp.add(rLeg)
    rLeg.add(rFoot)
    chest.add(lArm)
    lArm.add(lFore)
    lFore.add(lHand)
    chest.add(rArm)
    rArm.add(rFore)
    rFore.add(rHand)

    var bones = [
      hips,
      spine,
      chest,
      neck,
      head,
      lUp,
      lLeg,
      lFoot,
      rUp,
      rLeg,
      rFoot,
      lArm,
      lFore,
      lHand,
      rArm,
      rFore,
      rHand,
    ]

    var sw = vs.w
    var sh = vs.h
    var sd = vs.d
    var shoulderW = sw * vs.shoulder * cfg.shoulder
    var waistW = sw * vs.waist * cfg.waist
    var chestD = sd * cfg.chestDeep
    var legR = 0.07 * sw * vs.leg
    var armR = 0.055 * sw * vs.arm

    var parts = []

    // Pelvis — meets thighs
    appendSphere(
      parts,
      0,
      0.92 * sh,
      0,
      0.16 * waistW,
      _geoQ.sphereW,
      _geoQ.sphereH,
      0,
      1,
      0.85,
      pants,
    )
    appendJoint(parts, -0.1 * waistW, 0.88 * sh, 0, 0.062 * sw * vs.leg, 0, 5, 0.7, pants)
    appendJoint(parts, 0.1 * waistW, 0.88 * sh, 0, 0.062 * sw * vs.leg, 0, 8, 0.7, pants)
    // One tapered torso (waist → chest). Same cloth — no extra jacket shell.
    appendCyl(
      parts,
      0,
      1.16 * sh,
      0,
      0.168 * shoulderW,
      0.128 * waistW,
      0.42 * sh,
      _geoQ.radial,
      1,
      2,
      0.55,
      cloth,
    )
    appendSphere(
      parts,
      0,
      1.28 * sh,
      0.02 * chestD,
      0.155 * shoulderW,
      _geoQ.sphereW,
      _geoQ.sphereH,
      2,
      1,
      0.8,
      cloth,
    )
    // Collar
    appendCyl(
      parts,
      0,
      1.38 * sh,
      0.01 * chestD,
      0.08 * sw,
      0.07 * sw,
      0.06 * sh,
      8,
      2,
      3,
      0.55,
      mulHex(cloth, 0.75),
    )
    // Deltoids sit on the chest volume
    appendJoint(
      parts,
      -0.175 * shoulderW,
      1.28 * sh,
      0,
      0.072 * sw * vs.arm,
      2,
      11,
      0.65,
      cloth,
    )
    appendJoint(
      parts,
      0.175 * shoulderW,
      1.28 * sh,
      0,
      0.072 * sw * vs.arm,
      2,
      14,
      0.65,
      cloth,
    )
    // Neck
    appendCyl(
      parts,
      0,
      1.44 * sh,
      0,
      0.048 * sw,
      0.056 * sw,
      0.09 * sh,
      _geoQ.radial,
      3,
      4,
      0.6,
      skinHex,
    )
    // Skull base — neck blend only; visible cranium lives on Face (setFace)
    appendSphere(
      parts,
      0,
      1.495 * sh,
      0.004 * sd,
      0.066 * sw * vs.head,
      _geoQ.sphereW,
      _geoQ.sphereH,
      4,
      3,
      0.72,
      skinHex,
    )

    // Legs
    appendCyl(
      parts,
      -0.12 * waistW,
      0.74 * sh,
      0,
      legR * 1.28,
      legR * 1.08,
      0.4 * sh,
      _geoQ.radial,
      5,
      6,
      0.65,
      pants,
    )
    appendJoint(parts, -0.12 * waistW, 0.52 * sh, 0.01 * sd, 0.055 * sw * vs.leg, 5, 6, 0.55, pants)
    appendCyl(
      parts,
      -0.12 * waistW,
      0.36 * sh,
      0,
      legR * 1.02,
      legR * 0.82,
      0.34 * sh,
      _geoQ.radial,
      6,
      7,
      0.7,
      pants,
    )
    appendJoint(parts, -0.12 * waistW, 0.16 * sh, 0.03 * sd, 0.06 * sw * vs.leg, 6, 7, 0.7, boots)
    appendSphere(
      parts,
      -0.12 * waistW,
      0.1 * sh,
      0.05 * sd,
      0.072 * sw * vs.leg,
      _geoQ.sphereW,
      _geoQ.sphereH,
      7,
      6,
      0.85,
      boots,
    )
    appendBox(
      parts,
      -0.12 * waistW,
      0.045 * sh,
      0.09 * sd,
      0.11 * sw * vs.leg,
      0.055 * sh,
      0.18 * sd,
      7,
      null,
      1,
      boots,
    )
    appendBox(
      parts,
      -0.12 * waistW,
      0.07 * sh,
      0.02 * sd,
      0.09 * sw * vs.leg,
      0.08 * sh,
      0.1 * sd,
      7,
      6,
      0.75,
      mixHex(boots, 0x1a1e24, 0.35),
    )

    appendCyl(
      parts,
      0.12 * waistW,
      0.74 * sh,
      0,
      legR * 1.28,
      legR * 1.08,
      0.4 * sh,
      _geoQ.radial,
      8,
      9,
      0.65,
      pants,
    )
    appendJoint(parts, 0.12 * waistW, 0.52 * sh, 0.01 * sd, 0.055 * sw * vs.leg, 8, 9, 0.55, pants)
    appendCyl(
      parts,
      0.12 * waistW,
      0.36 * sh,
      0,
      legR * 1.02,
      legR * 0.82,
      0.34 * sh,
      _geoQ.radial,
      9,
      10,
      0.7,
      pants,
    )
    appendJoint(parts, 0.12 * waistW, 0.16 * sh, 0.03 * sd, 0.06 * sw * vs.leg, 9, 10, 0.7, boots)
    appendSphere(
      parts,
      0.12 * waistW,
      0.1 * sh,
      0.05 * sd,
      0.072 * sw * vs.leg,
      _geoQ.sphereW,
      _geoQ.sphereH,
      10,
      9,
      0.85,
      boots,
    )
    appendBox(
      parts,
      0.12 * waistW,
      0.045 * sh,
      0.09 * sd,
      0.11 * sw * vs.leg,
      0.055 * sh,
      0.18 * sd,
      10,
      null,
      1,
      boots,
    )
    appendBox(
      parts,
      0.12 * waistW,
      0.07 * sh,
      0.02 * sd,
      0.09 * sw * vs.leg,
      0.08 * sh,
      0.1 * sd,
      10,
      9,
      0.75,
      mixHex(boots, 0x1a1e24, 0.35),
    )

    // Arms (cylinders rotated to span X)
    var armY = 1.26 * sh
    function appendArmCyl(ox, rTop, rBot, len, rotZ, boneA, boneB, wA, hex) {
      var g = new THREE.CylinderGeometry(rTop, rBot, len, _geoQ.radial, 1)
      g.rotateZ(rotZ)
      g.translate(ox, armY, 0)
      skinPart(g, boneA, boneB, wA)
      paint(g, hex)
      parts.push(g)
    }
    appendArmCyl(
      -0.26 * shoulderW,
      armR * 1.18,
      armR * 1.02,
      0.28 * shoulderW,
      Math.PI / 2,
      11,
      12,
      0.65,
      cloth,
    )
    appendJoint(parts, -0.4 * shoulderW, armY, 0, 0.042 * sw * vs.arm, 11, 12, 0.55, cloth)
    appendArmCyl(
      -0.6 * shoulderW,
      armR,
      armR * 0.88,
      0.26 * shoulderW,
      Math.PI / 2,
      12,
      13,
      0.7,
      glove,
    )
    appendJoint(parts, -0.72 * shoulderW, armY, 0, 0.042 * sw * vs.arm, 12, 13, 0.7, glove)
    appendBox(
      parts,
      -0.8 * shoulderW,
      armY,
      0.015 * sd,
      0.09 * sw * vs.arm * cfg.glove,
      0.045 * sh,
      0.07 * sd,
      13,
      12,
      0.85,
      skinHex,
    )
    appendSphere(
      parts,
      -0.78 * shoulderW,
      armY,
      0.04 * sd,
      0.028 * sw * vs.arm * cfg.glove,
      8,
      6,
      13,
      null,
      1,
      skinHex,
    )
    appendArmCyl(
      0.26 * shoulderW,
      armR * 1.18,
      armR * 1.02,
      0.28 * shoulderW,
      -Math.PI / 2,
      14,
      15,
      0.65,
      cloth,
    )
    appendJoint(parts, 0.4 * shoulderW, armY, 0, 0.042 * sw * vs.arm, 14, 15, 0.55, cloth)
    appendArmCyl(
      0.6 * shoulderW,
      armR,
      armR * 0.88,
      0.26 * shoulderW,
      -Math.PI / 2,
      15,
      16,
      0.7,
      glove,
    )
    appendJoint(parts, 0.72 * shoulderW, armY, 0, 0.042 * sw * vs.arm, 15, 16, 0.7, glove)
    appendBox(
      parts,
      0.8 * shoulderW,
      armY,
      0.015 * sd,
      0.09 * sw * vs.arm * cfg.glove,
      0.045 * sh,
      0.07 * sd,
      16,
      15,
      0.85,
      skinHex,
    )
    appendSphere(
      parts,
      0.78 * shoulderW,
      armY,
      0.04 * sd,
      0.028 * sw * vs.arm * cfg.glove,
      8,
      6,
      16,
      null,
      1,
      skinHex,
    )

    // Mage robe volume (skinned under hips)
    if (cfg.robe) {
      appendCyl(
        parts,
        0,
        0.55 * sh,
        0,
        0.2 * waistW,
        0.3 * sw,
        0.5 * sh,
        10,
        0,
        1,
        0.7,
        mulHex(cloth, 0.8),
      )
    }

    var geo = applyVertexAO(mergeGeometries(parts))
    var mat = new THREE.MeshStandardMaterial({
      roughness: 0.48,
      metalness: 0.12,
      skinning: true,
      vertexColors: true,
    })
    var mesh = new THREE.SkinnedMesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.add(hips)
    var skeleton = new THREE.Skeleton(bones)
    mesh.bind(skeleton)

    var root = new THREE.Group()
    root.name = 'HeroRoot'
    root.userData.variant = o.variant || 'default'
    root.userData.look = look.id
    root.userData.quality = quality
    root.userData.source = 'procedural'
    root.add(mesh)
    addSkinnedOutline(mesh, skeleton, root)
    attachHeroDressing(bones, vs, look, palette, faceState)

    var wired = wireMixer(mesh, vs)
    return finishHero(
      o,
      look,
      quality,
      'procedural',
      root,
      mesh,
      wired,
      vs,
      palette,
      bones,
      faceState,
    )
  }

  global.PocketWebGLCharacter = {
    version: 9,
    clipNames: CLIP_NAMES.slice(),
    variants: VARIANT_NAMES.slice(),
    looks: LOOK_NAMES.slice(),
    qualities: QUALITY_NAMES.slice(),
    sources: SOURCE_NAMES.slice(),
    faceKeys: FACE_KEYS.slice(),
    createHero: createHero,
    createHeroAsync: createHeroAsync,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
