var e=`/**
 * Sepzok WebGL enemy kit — procedural skinned enemies (NOT character recolors).
 * Kinds: grunt · flyer · brute (distinct silhouettes / bone layouts).
 * Clips: idle · walk · hit · death
 * Qualities: low | medium | high. Default medium. Requires THREE.
 * HTML: three → enemyKit → main
 */
;(function (global) {
  var KIND_NAMES = ['grunt', 'flyer', 'brute']
  var CLIP_NAMES = ['idle', 'walk', 'hit', 'death']
  var QUALITIES = ['low', 'medium', 'high']

  /** Segment budgets — high > medium > low. */
  var SEG = {
    low: { radial: 6, sphereW: 8, sphereH: 6 },
    medium: { radial: 10, sphereW: 12, sphereH: 10 },
    high: { radial: 14, sphereW: 16, sphereH: 14 },
  }

  function requireThree() {
    if (typeof THREE === 'undefined') {
      throw new Error('PocketWebGLEnemy: THREE 未加载')
    }
  }

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error(
        'PocketWebGLEnemy: 未知 quality「' +
          quality +
          '」。可用：' +
          QUALITIES.join(' | '),
      )
    }
    return quality
  }

  function resolveKind(k) {
    if (typeof k !== 'string' || KIND_NAMES.indexOf(k) < 0) {
      throw new Error(
        'PocketWebGLEnemy: 未知 kind「' +
          k +
          '」。可用：' +
          KIND_NAMES.join(' | '),
      )
    }
    return k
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

  function ensureAttrs(geo) {
    if (!geo.attributes.normal) geo.computeVertexNormals()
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
    return geo
  }

  function appendCyl(parts, ox, oy, oz, rTop, rBot, h, rs, boneA, boneB, wA, hex) {
    var g = new THREE.CylinderGeometry(rTop, rBot, h, rs, 1)
    g.translate(ox, oy, oz)
    skinPart(g, boneA, boneB, wA)
    paint(g, hex)
    parts.push(ensureAttrs(g))
  }

  function appendSphere(parts, ox, oy, oz, r, ws, hs, boneA, boneB, wA, hex) {
    var g = new THREE.SphereGeometry(r, ws, hs)
    g.translate(ox, oy, oz)
    skinPart(g, boneA, boneB, wA)
    paint(g, hex)
    parts.push(ensureAttrs(g))
  }

  function appendBox(parts, ox, oy, oz, sx, sy, sz, boneA, boneB, wA, hex) {
    var g = new THREE.BoxGeometry(sx, sy, sz, 1, 1, 1)
    g.translate(ox, oy, oz)
    skinPart(g, boneA, boneB, wA)
    paint(g, hex)
    parts.push(ensureAttrs(g))
  }

  function appendCone(parts, ox, oy, oz, r, h, rs, boneA, boneB, wA, hex) {
    var g = new THREE.ConeGeometry(r, h, rs)
    g.translate(ox, oy, oz)
    skinPart(g, boneA, boneB, wA)
    paint(g, hex)
    parts.push(ensureAttrs(g))
  }

  function mergeGeometries(parts) {
    var total = 0
    var i
    for (i = 0; i < parts.length; i++) total += parts[i].attributes.position.count
    var pos = new Float32Array(total * 3)
    var nor = new Float32Array(total * 3)
    var uv = new Float32Array(total * 2)
    var col = new Float32Array(total * 3)
    var si = new Float32Array(total * 4)
    var sw = new Float32Array(total * 4)
    var idx = []
    var offset = 0
    var indexOffset = 0
    for (i = 0; i < parts.length; i++) {
      var g = parts[i]
      var n = g.attributes.position.count
      pos.set(g.attributes.position.array, offset * 3)
      nor.set(g.attributes.normal.array, offset * 3)
      uv.set(g.attributes.uv.array, offset * 2)
      col.set(g.attributes.color.array, offset * 3)
      si.set(g.attributes.skinIndex.array, offset * 4)
      sw.set(g.attributes.skinWeight.array, offset * 4)
      if (g.index) {
        for (var j = 0; j < g.index.count; j++) {
          idx.push(g.index.getX(j) + indexOffset)
        }
      } else {
        for (var k = 0; k < n; k++) idx.push(indexOffset + k)
      }
      offset += n
      indexOffset += n
    }
    var out = new THREE.BufferGeometry()
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    out.setAttribute('color', new THREE.BufferAttribute(col, 3))
    out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4))
    out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
    out.setIndex(idx)
    return out
  }

  function qTrack(name, times, values) {
    return new THREE.QuaternionKeyframeTrack(
      name + '.quaternion',
      times,
      values,
    )
  }

  function pTrack(name, times, values) {
    return new THREE.VectorKeyframeTrack(name + '.position', times, values)
  }

  function ax(x) {
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, 0))
    return [q.x, q.y, q.z, q.w]
  }

  function ay(y) {
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, y, 0))
    return [q.x, q.y, q.z, q.w]
  }

  function az(z) {
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, z))
    return [q.x, q.y, q.z, q.w]
  }

  function wireMixer(mesh, clipBuilder) {
    var mixer = new THREE.AnimationMixer(mesh)
    var clips = clipBuilder()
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
    actions.hit.setLoop(THREE.LoopOnce, 1)
    actions.hit.clampWhenFinished = true
    actions.death.setLoop(THREE.LoopOnce, 1)
    actions.death.clampWhenFinished = true
    var current = 'idle'
    function fadeTo(name, duration) {
      if (!actions[name]) {
        throw new Error(
          'PocketWebGLEnemy: 未知 clip「' +
            name +
            '」。可用：' +
            CLIP_NAMES.join(', '),
        )
      }
      var dur = typeof duration === 'number' ? duration : 0.16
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
    return { mixer: mixer, actions: actions, clips: clips, fadeTo: fadeTo, getCurrent: function () { return current } }
  }

  function finishEnemy(kind, quality, root, mesh, wired) {
    var current = 'idle'
    function setClip(name) {
      wired.fadeTo(name, 0.14)
      current = name
    }
    return {
      root: root,
      mesh: mesh,
      mixer: wired.mixer,
      actions: wired.actions,
      clips: wired.clips,
      clipNames: CLIP_NAMES.slice(),
      kind: kind,
      quality: quality,
      setClip: setClip,
      play: setClip,
      update: function (dt) {
        wired.mixer.update(dt)
      },
      getClip: function () {
        return current
      },
    }
  }

  /** Squat horned goblin — hunched, oversized head, stubby limbs (not humanoid hero). */
  function buildGrunt(s) {
    var root = new THREE.Group()
    root.name = 'Enemy_grunt'
    var pelvis = makeBone('Pelvis', 0, 0.42, 0)
    var torso = makeBone('Torso', 0, 0.18, 0.04)
    var cranium = makeBone('Cranium', 0, 0.22, 0.08)
    var hornL = makeBone('HornL', -0.12, 0.12, 0)
    var hornR = makeBone('HornR', 0.12, 0.12, 0)
    var thighL = makeBone('ThighL', -0.14, 0, 0)
    var shinL = makeBone('ShinL', 0, -0.22, 0)
    var thighR = makeBone('ThighR', 0.14, 0, 0)
    var shinR = makeBone('ShinR', 0, -0.22, 0)
    var armL = makeBone('ArmL', -0.28, 0.1, 0)
    var clawL = makeBone('ClawL', -0.22, -0.05, 0.05)
    var armR = makeBone('ArmR', 0.28, 0.1, 0)
    var clawR = makeBone('ClawR', 0.22, -0.05, 0.05)
    pelvis.add(torso)
    torso.add(cranium)
    cranium.add(hornL)
    cranium.add(hornR)
    pelvis.add(thighL)
    thighL.add(shinL)
    pelvis.add(thighR)
    thighR.add(shinR)
    torso.add(armL)
    armL.add(clawL)
    torso.add(armR)
    armR.add(clawR)
    var bones = [
      pelvis,
      torso,
      cranium,
      hornL,
      hornR,
      thighL,
      shinL,
      thighR,
      shinR,
      armL,
      clawL,
      armR,
      clawR,
    ]
    var BI = {}
    for (var bi = 0; bi < bones.length; bi++) BI[bones[bi].name] = bi

    var parts = []
    var skin = 0x6ab86a
    var dark = 0x3a6a3a
    var horn = 0xe8d090
    appendSphere(parts, 0, 0, 0.02, 0.22, s.sphereW, s.sphereH, BI.Pelvis, BI.Torso, 0.7, dark)
    appendSphere(parts, 0, 0.05, 0.06, 0.28, s.sphereW, s.sphereH, BI.Torso, BI.Cranium, 0.65, skin)
    appendSphere(parts, 0, 0.08, 0.1, 0.26, s.sphereW, s.sphereH, BI.Cranium, null, 1, skin)
    appendCone(parts, 0, 0.14, 0, 0.06, 0.22, s.radial, BI.HornL, BI.Cranium, 0.85, horn)
    appendCone(parts, 0, 0.14, 0, 0.06, 0.22, s.radial, BI.HornR, BI.Cranium, 0.85, horn)
    appendCyl(parts, 0, -0.08, 0, 0.09, 0.11, 0.2, s.radial, BI.ThighL, BI.ShinL, 0.7, dark)
    appendCyl(parts, 0, -0.1, 0.02, 0.07, 0.09, 0.2, s.radial, BI.ShinL, null, 1, 0x2a402a)
    appendCyl(parts, 0, -0.08, 0, 0.09, 0.11, 0.2, s.radial, BI.ThighR, BI.ShinR, 0.7, dark)
    appendCyl(parts, 0, -0.1, 0.02, 0.07, 0.09, 0.2, s.radial, BI.ShinR, null, 1, 0x2a402a)
    appendCyl(parts, 0, 0, 0, 0.07, 0.09, 0.26, s.radial, BI.ArmL, BI.ClawL, 0.65, skin)
    appendBox(parts, 0, 0, 0.04, 0.14, 0.08, 0.16, BI.ClawL, null, 1, horn)
    appendCyl(parts, 0, 0, 0, 0.07, 0.09, 0.26, s.radial, BI.ArmR, BI.ClawR, 0.65, skin)
    appendBox(parts, 0, 0, 0.04, 0.14, 0.08, 0.16, BI.ClawR, null, 1, horn)

    var geo = mergeGeometries(parts)
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.08,
      flatShading: true,
    })
    var mesh = new THREE.SkinnedMesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    var skeleton = new THREE.Skeleton(bones)
    mesh.add(pelvis)
    mesh.bind(skeleton)
    root.add(mesh)

    var wired = wireMixer(mesh, function () {
      return {
        idle: new THREE.AnimationClip('idle', 1.2, [
          qTrack('Torso', [0, 0.6, 1.2], [].concat(ax(0.12), ax(0.22), ax(0.12))),
          qTrack('Cranium', [0, 0.6, 1.2], [].concat(ax(-0.08), ax(0.05), ax(-0.08))),
        ]),
        walk: new THREE.AnimationClip('walk', 0.7, [
          qTrack('ThighL', [0, 0.35, 0.7], [].concat(ax(0.55), ax(-0.45), ax(0.55))),
          qTrack('ThighR', [0, 0.35, 0.7], [].concat(ax(-0.45), ax(0.55), ax(-0.45))),
          qTrack('ArmL', [0, 0.35, 0.7], [].concat(ax(-0.4), ax(0.35), ax(-0.4))),
          qTrack('ArmR', [0, 0.35, 0.7], [].concat(ax(0.35), ax(-0.4), ax(0.35))),
          qTrack('Torso', [0, 0.35, 0.7], [].concat(ay(0.08), ay(-0.08), ay(0.08))),
        ]),
        hit: new THREE.AnimationClip('hit', 0.35, [
          qTrack('Torso', [0, 0.12, 0.35], [].concat(ax(0.12), ax(-0.35), ax(0.1))),
          qTrack('Cranium', [0, 0.12, 0.35], [].concat(ax(0), ax(-0.4), ax(0))),
        ]),
        death: new THREE.AnimationClip('death', 0.9, [
          qTrack('Torso', [0, 0.4, 0.9], [].concat(ax(0.12), ax(0.9), ax(1.35))),
          pTrack('Pelvis', [0, 0.5, 0.9], [0, 0.42, 0, 0, 0.2, 0.1, 0, 0.05, 0.25]),
        ]),
      }
    })
    return finishEnemy('grunt', null, root, mesh, wired)
  }

  /** Insectoid flyer — winged torso, no biped legs, horizontal silhouette. */
  function buildFlyer(s) {
    var root = new THREE.Group()
    root.name = 'Enemy_flyer'
    var core = makeBone('Core', 0, 1.05, 0)
    var abdomen = makeBone('Abdomen', 0, -0.08, -0.22)
    var head = makeBone('HeadBug', 0, 0.05, 0.22)
    var wingUL = makeBone('WingUL', -0.1, 0.08, 0)
    var wingUR = makeBone('WingUR', 0.1, 0.08, 0)
    var wingLL = makeBone('WingLL', -0.08, -0.04, -0.05)
    var wingLR = makeBone('WingLR', 0.08, -0.04, -0.05)
    var sting = makeBone('Sting', 0, -0.05, -0.18)
    core.add(abdomen)
    core.add(head)
    core.add(wingUL)
    core.add(wingUR)
    core.add(wingLL)
    core.add(wingLR)
    abdomen.add(sting)
    var bones = [core, abdomen, head, wingUL, wingUR, wingLL, wingLR, sting]
    var BI = {}
    for (var bi = 0; bi < bones.length; bi++) BI[bones[bi].name] = bi

    var parts = []
    var body = 0xb8f0c8
    var wing = 0x88ffe0
    var tip = 0xff66aa
    appendSphere(parts, 0, 0, 0, 0.22, s.sphereW, s.sphereH, BI.Core, BI.Abdomen, 0.75, body)
    appendSphere(parts, 0, 0, -0.05, 0.16, s.sphereW, s.sphereH, BI.Abdomen, BI.Sting, 0.7, 0x80d0a0)
    appendCone(parts, 0, 0, -0.08, 0.05, 0.22, s.radial, BI.Sting, null, 1, tip)
    appendSphere(parts, 0, 0.02, 0.04, 0.14, s.sphereW, s.sphereH, BI.HeadBug, BI.Core, 0.8, body)
    appendBox(parts, -0.28, 0.02, 0, 0.55, 0.04, 0.22, BI.WingUL, BI.Core, 0.85, wing)
    appendBox(parts, 0.28, 0.02, 0, 0.55, 0.04, 0.22, BI.WingUR, BI.Core, 0.85, wing)
    appendBox(parts, -0.22, -0.02, -0.05, 0.42, 0.03, 0.16, BI.WingLL, BI.Core, 0.85, 0x66e0c8)
    appendBox(parts, 0.22, -0.02, -0.05, 0.42, 0.03, 0.16, BI.WingLR, BI.Core, 0.85, 0x66e0c8)

    var geo = mergeGeometries(parts)
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.15,
      emissive: new THREE.Color(0x204030),
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.95,
    })
    var mesh = new THREE.SkinnedMesh(geo, mat)
    mesh.castShadow = true
    var skeleton = new THREE.Skeleton(bones)
    mesh.add(core)
    mesh.bind(skeleton)
    root.add(mesh)

    var wired = wireMixer(mesh, function () {
      return {
        idle: new THREE.AnimationClip('idle', 0.8, [
          pTrack('Core', [0, 0.4, 0.8], [0, 1.05, 0, 0, 1.18, 0, 0, 1.05, 0]),
          qTrack('WingUL', [0, 0.2, 0.4, 0.6, 0.8], [].concat(az(0.35), az(-0.45), az(0.35), az(-0.45), az(0.35))),
          qTrack('WingUR', [0, 0.2, 0.4, 0.6, 0.8], [].concat(az(-0.35), az(0.45), az(-0.35), az(0.45), az(-0.35))),
        ]),
        walk: new THREE.AnimationClip('walk', 0.5, [
          pTrack('Core', [0, 0.25, 0.5], [0, 1.05, 0, 0, 1.25, 0.05, 0, 1.05, 0]),
          qTrack('WingUL', [0, 0.125, 0.25, 0.375, 0.5], [].concat(az(0.6), az(-0.7), az(0.6), az(-0.7), az(0.6))),
          qTrack('WingUR', [0, 0.125, 0.25, 0.375, 0.5], [].concat(az(-0.6), az(0.7), az(-0.6), az(0.7), az(-0.6))),
          qTrack('WingLL', [0, 0.125, 0.25, 0.375, 0.5], [].concat(az(0.4), az(-0.5), az(0.4), az(-0.5), az(0.4))),
          qTrack('WingLR', [0, 0.125, 0.25, 0.375, 0.5], [].concat(az(-0.4), az(0.5), az(-0.4), az(0.5), az(-0.4))),
        ]),
        hit: new THREE.AnimationClip('hit', 0.3, [
          qTrack('Core', [0, 0.1, 0.3], [].concat(ax(0), ax(-0.5), ax(0.1))),
          pTrack('Core', [0, 0.1, 0.3], [0, 1.05, 0, 0, 0.95, -0.08, 0, 1.05, 0]),
        ]),
        death: new THREE.AnimationClip('death', 0.85, [
          qTrack('Core', [0, 0.4, 0.85], [].concat(ax(0), ax(1.1), ax(1.6))),
          pTrack('Core', [0, 0.5, 0.85], [0, 1.05, 0, 0, 0.45, 0.1, 0, 0.12, 0.2]),
          qTrack('WingUL', [0, 0.85], [].concat(az(0.2), az(-1.2))),
          qTrack('WingUR', [0, 0.85], [].concat(az(-0.2), az(1.2))),
        ]),
      }
    })
    return finishEnemy('flyer', null, root, mesh, wired)
  }

  /** Hulking ape-brute — knuckle-walk proportions, massive arms, barrel chest. */
  function buildBrute(s) {
    var root = new THREE.Group()
    root.name = 'Enemy_brute'
    var hips = makeBone('HulkHips', 0, 0.55, 0)
    var belly = makeBone('Belly', 0, 0.2, 0.05)
    var chest = makeBone('HulkChest', 0, 0.28, 0.08)
    var skull = makeBone('Skull', 0, 0.2, 0.12)
    var legL = makeBone('HulkLegL', -0.18, 0, 0)
    var footL = makeBone('HulkFootL', 0, -0.28, 0.06)
    var legR = makeBone('HulkLegR', 0.18, 0, 0)
    var footR = makeBone('HulkFootR', 0, -0.28, 0.06)
    var shoulderL = makeBone('ShoulderL', -0.38, 0.05, 0.05)
    var elbowL = makeBone('ElbowL', -0.15, -0.35, 0.1)
    var fistL = makeBone('FistL', 0, -0.32, 0.08)
    var shoulderR = makeBone('ShoulderR', 0.38, 0.05, 0.05)
    var elbowR = makeBone('ElbowR', 0.15, -0.35, 0.1)
    var fistR = makeBone('FistR', 0, -0.32, 0.08)
    hips.add(belly)
    belly.add(chest)
    chest.add(skull)
    hips.add(legL)
    legL.add(footL)
    hips.add(legR)
    legR.add(footR)
    chest.add(shoulderL)
    shoulderL.add(elbowL)
    elbowL.add(fistL)
    chest.add(shoulderR)
    shoulderR.add(elbowR)
    elbowR.add(fistR)
    var bones = [
      hips,
      belly,
      chest,
      skull,
      legL,
      footL,
      legR,
      footR,
      shoulderL,
      elbowL,
      fistL,
      shoulderR,
      elbowR,
      fistR,
    ]
    var BI = {}
    for (var bi = 0; bi < bones.length; bi++) BI[bones[bi].name] = bi

    var parts = []
    var hide = 0x4a2848
    var plate = 0x201028
    var glow = 0xc040ff
    appendSphere(parts, 0, 0, 0, 0.32, s.sphereW, s.sphereH, BI.HulkHips, BI.Belly, 0.7, hide)
    appendSphere(parts, 0, 0.02, 0.04, 0.38, s.sphereW, s.sphereH, BI.Belly, BI.HulkChest, 0.65, hide)
    appendSphere(parts, 0, 0.04, 0.06, 0.42, s.sphereW, s.sphereH, BI.HulkChest, BI.Skull, 0.7, plate)
    appendSphere(parts, 0, 0.06, 0.08, 0.22, s.sphereW, s.sphereH, BI.Skull, null, 1, 0x301838)
    appendBox(parts, 0, 0.08, 0.12, 0.28, 0.1, 0.16, BI.Skull, null, 1, glow)
    appendCyl(parts, 0, -0.12, 0, 0.12, 0.14, 0.28, s.radial, BI.HulkLegL, BI.HulkFootL, 0.7, hide)
    appendBox(parts, 0, -0.04, 0.08, 0.18, 0.1, 0.28, BI.HulkFootL, null, 1, plate)
    appendCyl(parts, 0, -0.12, 0, 0.12, 0.14, 0.28, s.radial, BI.HulkLegR, BI.HulkFootR, 0.7, hide)
    appendBox(parts, 0, -0.04, 0.08, 0.18, 0.1, 0.28, BI.HulkFootR, null, 1, plate)
    appendCyl(parts, 0, -0.1, 0.04, 0.14, 0.16, 0.4, s.radial, BI.ShoulderL, BI.ElbowL, 0.65, hide)
    appendCyl(parts, 0, -0.12, 0.04, 0.12, 0.14, 0.36, s.radial, BI.ElbowL, BI.FistL, 0.7, hide)
    appendSphere(parts, 0, 0, 0.04, 0.16, s.sphereW, s.sphereH, BI.FistL, null, 1, glow)
    appendCyl(parts, 0, -0.1, 0.04, 0.14, 0.16, 0.4, s.radial, BI.ShoulderR, BI.ElbowR, 0.65, hide)
    appendCyl(parts, 0, -0.12, 0.04, 0.12, 0.14, 0.36, s.radial, BI.ElbowR, BI.FistR, 0.7, hide)
    appendSphere(parts, 0, 0, 0.04, 0.16, s.sphereW, s.sphereH, BI.FistR, null, 1, glow)

    var geo = mergeGeometries(parts)
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.55,
      metalness: 0.35,
      emissive: new THREE.Color(glow),
      emissiveIntensity: 0.2,
      flatShading: true,
    })
    var mesh = new THREE.SkinnedMesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    var skeleton = new THREE.Skeleton(bones)
    mesh.add(hips)
    mesh.bind(skeleton)
    root.add(mesh)

    // Orbiting energy ring (silhouette cue distinct from hero)
    var ring = new THREE.Mesh(
      ensureAttrs(new THREE.TorusGeometry(0.85, 0.06, Math.max(6, s.radial - 2), s.radial * 2)),
      new THREE.MeshStandardMaterial({
        color: 0x44f0d0,
        emissive: 0x22e0c0,
        emissiveIntensity: 0.75,
        metalness: 0.6,
        roughness: 0.3,
      }),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.y = 1.05
    ring.name = 'BruteRing'
    root.add(ring)

    var wired = wireMixer(mesh, function () {
      return {
        idle: new THREE.AnimationClip('idle', 1.4, [
          qTrack('Belly', [0, 0.7, 1.4], [].concat(ax(0.05), ax(0.15), ax(0.05))),
          qTrack('ShoulderL', [0, 0.7, 1.4], [].concat(ax(0.2), ax(0.35), ax(0.2))),
          qTrack('ShoulderR', [0, 0.7, 1.4], [].concat(ax(0.2), ax(0.35), ax(0.2))),
        ]),
        walk: new THREE.AnimationClip('walk', 0.85, [
          qTrack('HulkLegL', [0, 0.42, 0.85], [].concat(ax(0.45), ax(-0.35), ax(0.45))),
          qTrack('HulkLegR', [0, 0.42, 0.85], [].concat(ax(-0.35), ax(0.45), ax(-0.35))),
          qTrack('ShoulderL', [0, 0.42, 0.85], [].concat(ax(0.6), ax(0.15), ax(0.6))),
          qTrack('ShoulderR', [0, 0.42, 0.85], [].concat(ax(0.15), ax(0.6), ax(0.15))),
          qTrack('ElbowL', [0, 0.42, 0.85], [].concat(ax(0.3), ax(0.7), ax(0.3))),
          qTrack('ElbowR', [0, 0.42, 0.85], [].concat(ax(0.7), ax(0.3), ax(0.7))),
          pTrack('HulkHips', [0, 0.42, 0.85], [0, 0.55, 0, 0, 0.62, 0, 0, 0.55, 0]),
        ]),
        hit: new THREE.AnimationClip('hit', 0.4, [
          qTrack('HulkChest', [0, 0.15, 0.4], [].concat(ax(0), ax(-0.45), ax(0.05))),
          qTrack('Skull', [0, 0.15, 0.4], [].concat(ax(0), ax(-0.55), ax(0))),
        ]),
        death: new THREE.AnimationClip('death', 1.0, [
          qTrack('Belly', [0, 0.45, 1.0], [].concat(ax(0.05), ax(0.85), ax(1.4))),
          pTrack('HulkHips', [0, 0.55, 1.0], [0, 0.55, 0, 0, 0.25, 0.15, 0, 0.08, 0.35]),
          qTrack('ShoulderL', [0, 1.0], [].concat(ax(0.2), ax(1.2))),
          qTrack('ShoulderR', [0, 1.0], [].concat(ax(0.2), ax(1.2))),
        ]),
      }
    })
    var enemy = finishEnemy('brute', null, root, mesh, wired)
    var baseUpdate = enemy.update
    enemy.update = function (dt) {
      baseUpdate(dt)
      ring.rotation.z += dt * 0.9
    }
    return enemy
  }

  var BUILDERS = {
    grunt: buildGrunt,
    flyer: buildFlyer,
    brute: buildBrute,
  }

  /**
   * @param {{ kind: string, quality?: string, scale?: number }} opts
   */
  function createEnemy(opts) {
    requireThree()
    var o = opts || {}
    var kind = resolveKind(o.kind)
    var quality = resolveQuality(o.quality)
    var s = SEG[quality]
    var enemy = BUILDERS[kind](s)
    enemy.quality = quality
    enemy.root.userData.enemyKind = kind
    enemy.root.userData.quality = quality
    enemy.root.userData.source = 'procedural'
    if (typeof o.scale === 'number') enemy.root.scale.setScalar(o.scale)
    return enemy
  }

  function list() {
    return KIND_NAMES.slice()
  }

  global.PocketWebGLEnemy = {
    version: 1,
    kinds: KIND_NAMES.slice(),
    clips: CLIP_NAMES.slice(),
    qualities: QUALITIES.slice(),
    segments: SEG,
    list: list,
    createEnemy: createEnemy,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`;export{e as default};