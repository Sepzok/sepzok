import{r as e}from"./rolldown-runtime-BWaJ3C7D.js";var t=e({default:()=>n}),n=`/**
 * Sepzok 2D Actor pose evaluator — no canvas / no THREE.
 * Load before actor2dCore.js. Global: PocketActor2DPose
 */
;(function (global) {
  var DEG = Math.PI / 180
  var DEFAULT_PHYSICS_DT = 1 / 60

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v
  }

  function lerp(a, b, t) {
    return a + (b - a) * t
  }

  function sampleKeys(keys, time) {
    if (!keys || !keys.length) return 0
    if (keys.length === 1) return keys[0][1]
    if (time <= keys[0][0]) return keys[0][1]
    var last = keys[keys.length - 1]
    if (time >= last[0]) return last[1]
    for (var i = 0; i < keys.length - 1; i++) {
      var a = keys[i]
      var b = keys[i + 1]
      if (time >= a[0] && time <= b[0]) {
        var span = b[0] - a[0]
        if (span <= 0) return b[1]
        return lerp(a[1], b[1], (time - a[0]) / span)
      }
    }
    return last[1]
  }

  function listMotions(bundle) {
    if (!bundle || !bundle.motions) return []
    return Object.keys(bundle.motions)
  }

  function firstLoopingMotion(bundle) {
    var names = listMotions(bundle)
    var i
    for (i = 0; i < names.length; i++) {
      if (bundle.motions[names[i]] && bundle.motions[names[i]].loop) return names[i]
    }
    return names[0] || ''
  }

  function listParams(bundle) {
    if (!bundle || !bundle.params) return []
    return Object.keys(bundle.params)
  }

  function listExpressions(bundle) {
    var list = bundle && bundle.expressions
    if (!list) return []
    return list.map(function (ex) {
      return ex.id
    }).filter(Boolean)
  }

  function listVisemes(bundle) {
    var vis = bundle && bundle.lip && bundle.lip.visemes
    if (!vis) return []
    return Object.keys(vis)
  }

  function paramsByRole(bundle, role) {
    var out = []
    var defs = (bundle && bundle.params) || {}
    Object.keys(defs).forEach(function (id) {
      if (defs[id] && defs[id].role === role) out.push(id)
    })
    return out
  }

  function tapMotionName(bundle) {
    var declared =
      (bundle && bundle.manifest && bundle.manifest.tapRole) ||
      (bundle && bundle.tapRole)
    if (declared && bundle.motions && bundle.motions[declared]) return declared
    return ''
  }

  function mat2Mul(a, b) {
    return {
      a: a.a * b.a + a.c * b.b,
      b: a.b * b.a + a.d * b.b,
      c: a.a * b.c + a.c * b.d,
      d: a.b * b.c + a.d * b.d,
      tx: a.a * b.tx + a.c * b.ty + a.tx,
      ty: a.b * b.tx + a.d * b.ty + a.ty,
    }
  }

  function mat2Apply(aff, x, y) {
    return {
      x: aff.a * x + aff.c * y + aff.tx,
      y: aff.b * x + aff.d * y + aff.ty,
    }
  }

  function mat2Invert(aff) {
    var det = aff.a * aff.d - aff.b * aff.c
    if (Math.abs(det) < 1e-8) return null
    var inv = 1 / det
    return {
      a: aff.d * inv,
      b: -aff.b * inv,
      c: -aff.c * inv,
      d: aff.a * inv,
      tx: (aff.c * aff.ty - aff.d * aff.tx) * inv,
      ty: (aff.b * aff.tx - aff.a * aff.ty) * inv,
    }
  }

  function localAffine(x, y, rotationDeg) {
    var r = (rotationDeg || 0) * DEG
    var c = Math.cos(r)
    var s = Math.sin(r)
    return { a: c, b: s, c: -s, d: c, tx: x || 0, ty: y || 0 }
  }

  function identityAffine() {
    return { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 }
  }

  function pointInPoly(pts, p) {
    var inside = false
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0]
      var yi = pts[i][1]
      var xj = pts[j][0]
      var yj = pts[j][1]
      if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi + 1e-12) + xi) {
        inside = !inside
      }
    }
    return inside
  }

  function isSkinnedPart(part) {
    if (!part || !part.mesh) return false
    if (Array.isArray(part.mesh.verts) && part.mesh.verts.length >= 3) return true
    return !!(part.mesh.cols >= 1 && part.mesh.rows >= 1)
  }

  function boneIndex(bones) {
    var map = Object.create(null)
    for (var i = 0; i < bones.length; i++) map[bones[i].id] = bones[i]
    return map
  }

  function defaultParamValue(def) {
    return def && def.default != null ? def.default : 0
  }

  function clampParam(def, raw) {
    var lo = def && def.min != null ? def.min : raw
    var hi = def && def.max != null ? def.max : raw
    return clamp(raw, lo, hi)
  }

  function sortKeyforms(kfs) {
    return (kfs || []).slice().sort(function (a, b) {
      return (a.value || 0) - (b.value || 0)
    })
  }

  function lerpBoneDelta(a, b, t) {
    var out = {}
    var keys = {}
    var k
    if (a) for (k in a) keys[k] = true
    if (b) for (k in b) keys[k] = true
    Object.keys(keys).forEach(function (prop) {
      var av = a && a[prop] != null ? a[prop] : 0
      var bv = b && b[prop] != null ? b[prop] : 0
      out[prop] = lerp(av, bv, t)
    })
    return out
  }

  function identityWarpPoints() {
    return [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]
  }

  function lerpPointList(a, b, t) {
    var rest = identityWarpPoints()
    var n = Math.max((a && a.length) || 0, (b && b.length) || 0, rest.length)
    var out = []
    for (var i = 0; i < n; i++) {
      var fallback = rest[i] || [0, 0]
      var ap = (a && a[i]) || fallback
      var bp = (b && b[i]) || fallback
      out.push([lerp(ap[0], bp[0], t), lerp(ap[1], bp[1], t)])
    }
    return out
  }

  function clonePointList(pts) {
    return (pts || []).map(function (p) {
      return [p[0], p[1]]
    })
  }

  function addDeformerPoints(acc, pts) {
    if (!pts || !pts.length) return acc
    if (!acc || !acc.length) return clonePointList(pts)
    var rest = identityWarpPoints()
    var n = Math.max(acc.length, pts.length, rest.length)
    var out = []
    for (var i = 0; i < n; i++) {
      var r = rest[i] || [0, 0]
      var a = acc[i] || r
      var b = pts[i] || r
      out.push([r[0] + (a[0] - r[0]) + (b[0] - r[0]), r[1] + (a[1] - r[1]) + (b[1] - r[1])])
    }
    return out
  }

  function sampleKeyforms(kfs, value) {
    var list = sortKeyforms(kfs)
    if (!list.length) return { bones: {}, verts: {}, deformers: {} }
    if (value <= list[0].value) {
      return {
        bones: list[0].bones || {},
        verts: list[0].verts || {},
        deformers: list[0].deformers || {},
      }
    }
    var last = list[list.length - 1]
    if (value >= last.value) {
      return {
        bones: last.bones || {},
        verts: last.verts || {},
        deformers: last.deformers || {},
      }
    }
    for (var i = 0; i < list.length - 1; i++) {
      var a = list[i]
      var b = list[i + 1]
      if (value >= a.value && value <= b.value) {
        var span = b.value - a.value
        var t = span <= 0 ? 1 : (value - a.value) / span
        var bones = Object.create(null)
        var ids = {}
        var id
        if (a.bones) for (id in a.bones) ids[id] = true
        if (b.bones) for (id in b.bones) ids[id] = true
        Object.keys(ids).forEach(function (boneId) {
          bones[boneId] = lerpBoneDelta(a.bones && a.bones[boneId], b.bones && b.bones[boneId], t)
        })
        var verts = Object.create(null)
        var parts = {}
        if (a.verts) for (id in a.verts) parts[id] = true
        if (b.verts) for (id in b.verts) parts[id] = true
        Object.keys(parts).forEach(function (partId) {
          var av = (a.verts && a.verts[partId]) || []
          var bv = (b.verts && b.verts[partId]) || []
          var n = Math.max(av.length, bv.length)
          var row = []
          for (var vi = 0; vi < n; vi++) {
            var ap = av[vi] || [0, 0]
            var bp = bv[vi] || [0, 0]
            row.push([lerp(ap[0], bp[0], t), lerp(ap[1], bp[1], t)])
          }
          verts[partId] = row
        })
        var deformers = Object.create(null)
        var defIds = {}
        if (a.deformers) for (id in a.deformers) defIds[id] = true
        if (b.deformers) for (id in b.deformers) defIds[id] = true
        Object.keys(defIds).forEach(function (did) {
          var ad = (a.deformers && a.deformers[did] && a.deformers[did].points) || []
          var bd = (b.deformers && b.deformers[did] && b.deformers[did].points) || []
          deformers[did] = { points: lerpPointList(ad, bd, t) }
        })
        return { bones: bones, verts: verts, deformers: deformers }
      }
    }
    return {
      bones: last.bones || {},
      verts: last.verts || {},
      deformers: last.deformers || {},
    }
  }

  function applyBoneDelta(local, delta) {
    if (!delta) return
    if (delta.x != null) local.x += delta.x
    if (delta.y != null) local.y += delta.y
    if (delta.rotation != null) local.rotation += delta.rotation
    if (delta['rotation.z'] != null) local.rotation += delta['rotation.z']
  }

  function expressionList(bundle) {
    return (bundle && bundle.expressions) || []
  }

  function findExpression(bundle, id) {
    var list = expressionList(bundle)
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i]
    }
    return null
  }

  function applyExpressionParams(paramValues, bundle, ids, weights) {
    var applied = []
    if (!ids) return applied
    var list = Array.isArray(ids) ? ids : [ids]
    var wmap = weights || {}
    for (var i = 0; i < list.length; i++) {
      var ex = findExpression(bundle, list[i])
      if (!ex || !ex.params) continue
      applied.push(ex.id)
      var weight = wmap[ex.id] != null ? wmap[ex.id] : 1
      Object.keys(ex.params).forEach(function (pid) {
        var def = bundle.params && bundle.params[pid]
        var target = ex.params[pid]
        var cur = paramValues[pid] != null ? paramValues[pid] : defaultParamValue(def)
        paramValues[pid] = clampParam(def, lerp(cur, target, weight))
      })
    }
    return applied
  }

  function speechText(input) {
    if (input == null) return ''
    if (typeof input === 'string') return input
    if (typeof input.viseme === 'string' && input.viseme) return input.viseme
    if (typeof input.text === 'string') return input.text
    return ''
  }

  function mapSpeechToViseme(bundle, input) {
    var table = bundle && bundle.lip && bundle.lip.visemes
    if (!table) return ''
    var text = speechText(input).trim()
    if (!text) return ''
    if (table[text]) return text
    var map = (bundle.lip && bundle.lip.map) || {}
    if (map[text] && table[map[text]]) return map[text]
    var last = text.charAt(text.length - 1)
    if (table[last]) return last
    if (map[last] && table[map[last]]) return map[last]
    var low = text.toLowerCase()
    if (table[low]) return low
    if (map[low] && table[map[low]]) return map[low]
    var tokens = low.split(/\\s+/)
    var token = tokens[tokens.length - 1]
    if (table[token]) return token
    if (map[token] && table[map[token]]) return map[token]
    return ''
  }

  function applyViseme(paramValues, bundle, visemeId) {
    if (!visemeId) return null
    var table = bundle.lip && bundle.lip.visemes
    if (!table || !table[visemeId]) return null
    var row = table[visemeId]
    Object.keys(row).forEach(function (pid) {
      var def = bundle.params && bundle.params[pid]
      paramValues[pid] = clampParam(def, row[pid])
    })
    return visemeId
  }

  function applyLook(paramValues, bundle, look) {
    if (!look) return
    var defs = bundle.params || {}
    Object.keys(defs).forEach(function (id) {
      var def = defs[id]
      if (!def || !def.role) return
      if (def.role === 'lookX' && look.x != null) {
        paramValues[id] = clampParam(def, look.x)
      }
      if (def.role === 'lookY' && look.y != null) {
        paramValues[id] = clampParam(def, look.y)
      }
    })
  }

  function applyBinds(locals, partScale, paramValues, bundle) {
    var defs = bundle.params || {}
    Object.keys(paramValues).forEach(function (pid) {
      var def = defs[pid]
      if (!def || !def.bind) return
      var v = paramValues[pid]
      for (var i = 0; i < def.bind.length; i++) {
        var bind = def.bind[i]
        var scale = bind.scale != null ? bind.scale : 1
        var val = v * scale
        if (bind.bone && locals[bind.bone]) {
          var local = locals[bind.bone]
          if (bind.prop === 'x') local.x = local.restX + val
          else if (bind.prop === 'y') local.y = local.restY + val
          else if (bind.prop === 'rotation.z' || bind.prop === 'rotation') {
            local.rotation = local.restRotation + val
          }
        }
        if (bind.part) {
          if (!partScale[bind.part]) partScale[bind.part] = { x: 1, y: 1 }
          if (bind.prop === 'scale.x') partScale[bind.part].x = val
          else if (bind.prop === 'scale.y') partScale[bind.part].y = val
        }
      }
    })
  }

  function applyMotionTracks(locals, paramValues, bundle, motionName, time) {
    if (!motionName || !bundle.motions || !bundle.motions[motionName]) return
    var motion = bundle.motions[motionName]
    if (motion.format && motion.format !== 'pocket-2d-motion') {
      throw new Error('PocketActor2D: motion 格式无效')
    }
    var tracks = motion.tracks || []
    for (var i = 0; i < tracks.length; i++) {
      var tr = tracks[i]
      var val = sampleKeys(tr.keys, time)
      if (tr.target === 'param') {
        var def = bundle.params && bundle.params[tr.id]
        paramValues[tr.id] = clampParam(def, val)
      } else if (tr.target === 'bone' && locals[tr.id]) {
        var local = locals[tr.id]
        if (tr.prop === 'x') local.x = local.restX + val
        else if (tr.prop === 'y') local.y = local.restY + val
        else if (tr.prop === 'rotation.z' || tr.prop === 'rotation') {
          local.rotation = local.restRotation + val
        }
      }
    }
  }

  function computeWorld(bones, locals) {
    var world = Object.create(null)
    var pending = bones.slice()
    var guard = 0
    while (pending.length && guard < bones.length * bones.length) {
      guard += 1
      var next = []
      for (var i = 0; i < pending.length; i++) {
        var bone = pending[i]
        var local = locals[bone.id]
        var aff = localAffine(local.x, local.y, local.rotation)
        if (!bone.parent) {
          world[bone.id] = aff
        } else if (world[bone.parent]) {
          world[bone.id] = mat2Mul(world[bone.parent], aff)
        } else {
          next.push(bone)
        }
      }
      pending = next
    }
    for (var j = 0; j < pending.length; j++) {
      var leftover = locals[pending[j].id]
      world[pending[j].id] = localAffine(leftover.x, leftover.y, leftover.rotation)
    }
    return world
  }

  function clonePhysicsState(state) {
    if (!state) return { groups: Object.create(null) }
    return JSON.parse(JSON.stringify(state))
  }

  function tickPhysicsGroup(group, inputValue, state, dt) {
    var nodes = group.nodes || []
    if (!nodes.length) return 0
    if (!state.nodes) state.nodes = []
    var prev = inputValue
    var last = inputValue
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i]
      if (!state.nodes[i]) {
        state.nodes[i] = { pos: inputValue, vel: 0 }
      }
      var stiffness = node.stiffness != null ? node.stiffness : 8
      var damping = node.damping != null ? node.damping : 0.4
      var mass = node.mass != null ? node.mass : 1
      var rest = node.length != null ? node.length : 0
      var target = prev + rest
      var cur = state.nodes[i]
      var force = stiffness * (target - cur.pos) - damping * cur.vel
      var acc = force / (mass || 1)
      cur.vel += acc * dt
      cur.pos += cur.vel * dt
      prev = cur.pos
      last = cur.pos
    }
    return last
  }

  function applyPhysics(bundle, locals, paramValues, world, input) {
    var phys = bundle.physics
    if (!phys || !phys.groups || !phys.groups.length) {
      return { groups: Object.create(null) }
    }
    var dt = input.physicsDt != null ? input.physicsDt : DEFAULT_PHYSICS_DT
    var steps = input.physicsSteps != null ? input.physicsSteps : 0
    var state = clonePhysicsState(input.physicsState)
    if (steps < 1) return state
    for (var s = 0; s < steps; s++) {
      for (var gi = 0; gi < phys.groups.length; gi++) {
        var group = phys.groups[gi]
        var gid = group.id || String(gi)
        if (!state.groups[gid]) state.groups[gid] = { nodes: [] }
        var src = 0
        if (group.input && group.input.param) {
          src = paramValues[group.input.param] || 0
        } else if (group.input && group.input.bone) {
          var bone = locals[group.input.bone]
          if (bone) {
            var prop = group.input.prop || 'rotation'
            if (prop === 'x') src = bone.x - bone.restX
            else if (prop === 'y') src = bone.y - bone.restY
            else src = bone.rotation - bone.restRotation
          }
        }
        var outVal = tickPhysicsGroup(group, src, state.groups[gid], dt)
        if (group.output && group.output.bone && locals[group.output.bone]) {
          var dest = locals[group.output.bone]
          var oprop = group.output.prop || 'rotation'
          if (oprop === 'x') dest.x = dest.restX + outVal
          else if (oprop === 'y') dest.y = dest.restY + outVal
          else dest.rotation = dest.restRotation + outVal
        }
        if (group.output && group.output.param) {
          var odef = bundle.params && bundle.params[group.output.param]
          paramValues[group.output.param] = clampParam(odef, outVal)
        }
      }
    }
    return state
  }

  function bilinear(p00, p10, p01, p11, u, v) {
    var a = lerp(p00[0], p10[0], u)
    var b = lerp(p01[0], p11[0], u)
    var c = lerp(p00[1], p10[1], u)
    var d = lerp(p01[1], p11[1], u)
    return [lerp(a, b, v), lerp(c, d, v)]
  }

  function applyWarp(verts, deformer) {
    var cols = deformer.cols | 0
    var rows = deformer.rows | 0
    var pts = deformer.points
    if (cols < 1 || rows < 1 || !pts || pts.length !== (cols + 1) * (rows + 1)) return verts
    var out = []
    for (var i = 0; i < verts.length; i++) {
      var lx = verts[i].lx
      var ly = verts[i].ly
      var u = verts[i].u != null ? verts[i].u : 0.5
      var v = verts[i].v != null ? verts[i].v : 0.5
      var cx = Math.min(cols - 1, Math.max(0, Math.floor(u * cols)))
      var ry = Math.min(rows - 1, Math.max(0, Math.floor(v * rows)))
      var lu = cols > 0 ? u * cols - cx : 0
      var lv = rows > 0 ? v * rows - ry : 0
      var i00 = ry * (cols + 1) + cx
      var i10 = i00 + 1
      var i01 = i00 + (cols + 1)
      var i11 = i01 + 1
      var disp = bilinear(pts[i00], pts[i10], pts[i01], pts[i11], lu, lv)
      out.push({
        lx: lx + (disp[0] - (cx + lu) / cols) * (verts[i].spanX || 1),
        ly: ly + (disp[1] - (ry + lv) / rows) * (verts[i].spanY || 1),
        u: u,
        v: v,
      })
    }
    return out
  }

  function applyRotateDeformer(verts, deformer) {
    var angle = (deformer.angle || 0) * DEG
    var cx = (deformer.center && deformer.center[0]) || 0
    var cy = (deformer.center && deformer.center[1]) || 0
    var c = Math.cos(angle)
    var s = Math.sin(angle)
    return verts.map(function (vt) {
      var dx = vt.lx - cx
      var dy = vt.ly - cy
      return {
        lx: cx + dx * c - dy * s,
        ly: cy + dx * s + dy * c,
        u: vt.u,
        v: vt.v,
      }
    })
  }

  function deformerTargets(deformer) {
    return deformer.targets || deformer.parts || []
  }

  function applyDeformers(partId, verts, bundle, overlays) {
    var list = bundle.deformers || []
    var cur = verts
    for (var i = 0; i < list.length; i++) {
      var d = list[i]
      var targets = deformerTargets(d)
      if (targets.indexOf(partId) < 0) continue
      var over = overlays && overlays[d.id]
      var pts = over && over.points
      var used = d
      if (pts && pts.length) {
        used = {
          id: d.id,
          type: d.type,
          cols: d.cols,
          rows: d.rows,
          points: pts,
          center: d.center,
          angle: d.angle,
          targets: d.targets,
          parts: d.parts,
        }
      }
      if (d.type === 'warp') cur = applyWarp(cur, used)
      else if (d.type === 'rotate') cur = applyRotateDeformer(cur, used)
    }
    return cur
  }

  function meshBindVerts(part) {
    if (part.mesh && Array.isArray(part.mesh.verts) && part.mesh.verts.length) {
      var uvs = part.mesh.uvs || []
      return part.mesh.verts.map(function (vt, i) {
        var uv = uvs[i] || [0.5, 0.5]
        return {
          lx: vt[0],
          ly: vt[1],
          u: uv[0],
          v: uv[1],
        }
      })
    }
    var cols = (part.mesh && part.mesh.cols) || 1
    var rows = (part.mesh && part.mesh.rows) || 1
    var verts = []
    for (var ry = 0; ry <= rows; ry++) {
      for (var cx = 0; cx <= cols; cx++) {
        var u = cols > 0 ? cx / cols : 0
        var v = rows > 0 ? ry / rows : 0
        verts.push({
          lx: (u - (part.originX != null ? part.originX : 0.5)) * part.width,
          ly: ((part.originY != null ? part.originY : 0.5) - v) * part.height,
          u: u,
          v: v,
          spanX: part.width,
          spanY: part.height,
        })
      }
    }
    return verts
  }

  function meshInfluences(part, boneIds) {
    var verts = meshBindVerts(part)
    var count = verts.length
    var influences = []
    if (part.mesh && Array.isArray(part.mesh.weights)) {
      if (part.mesh.weights.length !== count) {
        throw new Error('PocketActor2D: part「' + part.id + '」mesh.weights 长度应为 ' + count)
      }
      for (var vi = 0; vi < count; vi++) {
        var row = part.mesh.weights[vi]
        if (!Array.isArray(row) || !row.length) {
          throw new Error('PocketActor2D: part「' + part.id + '」mesh.weights[' + vi + '] 无效')
        }
        var inf = []
        for (var ii = 0; ii < row.length; ii++) {
          var entry = row[ii]
          var bone = entry.bone
          var w = Number(entry.w != null ? entry.w : entry.weight)
          if (!bone || !boneIds[bone]) {
            throw new Error('PocketActor2D: part「' + part.id + '」未知权重 bone「' + bone + '」')
          }
          inf.push({ bone: bone, w: w })
        }
        influences.push(inf)
      }
    } else {
      var primary = part.bone
      if (!boneIds[primary]) {
        throw new Error('PocketActor2D: part「' + part.id + '」绑定未知 bone')
      }
      for (var vj = 0; vj < count; vj++) {
        influences.push([{ bone: primary, w: 1 }])
      }
    }
    return { verts: verts, influences: influences }
  }

  function captureBindLocals(influences, verts, bindAffines) {
    var bindLocals = []
    for (var vi = 0; vi < verts.length; vi++) {
      var rootBind = { x: 0, y: 0 }
      var infRow = influences[vi]
      var wSum = 0
      for (var ii = 0; ii < infRow.length; ii++) wSum += infRow[ii].w
      if (wSum <= 0) wSum = 1
      for (var ij = 0; ij < infRow.length; ij++) {
        var inf = infRow[ij]
        var aff = bindAffines[inf.bone]
        var world = mat2Apply(aff, verts[vi].lx, verts[vi].ly)
        rootBind.x += (inf.w / wSum) * world.x
        rootBind.y += (inf.w / wSum) * world.y
      }
      var locals = []
      for (var ik = 0; ik < infRow.length; ik++) {
        var inf2 = infRow[ik]
        var inv = mat2Invert(bindAffines[inf2.bone])
        if (!inv) {
          throw new Error('PocketActor2D: bone「' + inf2.bone + '」bind 矩阵不可逆')
        }
        var local = mat2Apply(inv, rootBind.x, rootBind.y)
        locals.push({ bone: inf2.bone, w: inf2.w, lx: local.x, ly: local.y })
      }
      bindLocals.push(locals)
    }
    return bindLocals
  }

  function skinVerts(bindLocals, boneAffines) {
    var out = []
    for (var vi = 0; vi < bindLocals.length; vi++) {
      var locals = bindLocals[vi]
      var wx = 0
      var wy = 0
      var wSum = 0
      for (var li = 0; li < locals.length; li++) {
        var inf = locals[li]
        var aff = boneAffines[inf.bone]
        if (!aff) continue
        var p = mat2Apply(aff, inf.lx, inf.ly)
        wx += inf.w * p.x
        wy += inf.w * p.y
        wSum += inf.w
      }
      if (wSum <= 0) wSum = 1
      out.push({ x: wx / wSum, y: wy / wSum })
    }
    return out
  }

  function meshIndices(part, vertCount) {
    if (part.mesh && Array.isArray(part.mesh.indices) && part.mesh.indices.length) {
      return part.mesh.indices.slice()
    }
    var cols = (part.mesh && part.mesh.cols) || 0
    var rows = (part.mesh && part.mesh.rows) || 0
    if (cols < 1 || rows < 1) return []
    var idx = []
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var i0 = y * (cols + 1) + x
        var i1 = i0 + 1
        var i2 = i0 + (cols + 1)
        var i3 = i2 + 1
        idx.push(i0, i2, i1, i1, i2, i3)
      }
    }
    return idx
  }

  function partCutout(part) {
    if (part.cutout && part.cutout.length >= 3) return part.cutout
    return [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]
  }

  function partWorldPoly(part, world, locals) {
    var boneId = part.bone
    var aff = world[boneId] || identityAffine()
    var ox = part.originX != null ? part.originX : 0.5
    var oy = part.originY != null ? part.originY : 0.5
    var w = part.width || 1
    var h = part.height || 1
    return partCutout(part).map(function (uv) {
      var lx = (uv[0] - ox) * w
      var ly = (oy - uv[1]) * h
      var p = mat2Apply(aff, lx, ly)
      return [p.x, p.y]
    })
  }

  function clipContains(bundle, world, locals, partId, point) {
    var parts = bundle.rig.parts
    var part = null
    var i
    for (i = 0; i < parts.length; i++) {
      if (parts[i].id === partId) part = parts[i]
    }
    if (!part) return false
    var maskId = part.clip && part.clip.mask
    if (!maskId) {
      return pointInPoly(partWorldPoly(part, world, locals), point)
    }
    var mask = null
    for (i = 0; i < parts.length; i++) {
      if (parts[i].id === maskId) mask = parts[i]
    }
    if (!mask) return false
    var inSelf = pointInPoly(partWorldPoly(part, world, locals), point)
    var inMask = pointInPoly(partWorldPoly(mask, world, locals), point)
    return inSelf && inMask
  }

  function restLocals(bones) {
    var locals = Object.create(null)
    for (var i = 0; i < bones.length; i++) {
      var b = bones[i]
      locals[b.id] = {
        x: b.x || 0,
        y: b.y || 0,
        rotation: b.rotation || 0,
        restX: b.x || 0,
        restY: b.y || 0,
        restRotation: b.rotation || 0,
      }
    }
    return locals
  }

  function evaluate(bundle, input) {
    if (!bundle || !bundle.rig || !bundle.rig.bones) {
      throw new Error('PocketActor2D: model bundle 无效')
    }
    var inp = input || {}
    var bones = bundle.rig.bones
    var parts = bundle.rig.parts || []
    var locals = restLocals(bones)
    var paramValues = Object.create(null)
    var defs = bundle.params || {}
    Object.keys(defs).forEach(function (pid) {
      paramValues[pid] = defaultParamValue(defs[pid])
    })
    var partScale = Object.create(null)
    for (var pi = 0; pi < parts.length; pi++) {
      partScale[parts[pi].id] = { x: 1, y: 1 }
    }

    var motionName = inp.motion != null ? inp.motion : ''
    var time = inp.time != null ? inp.time : 0
    applyMotionTracks(locals, paramValues, bundle, motionName, time)

    if (inp.params) {
      Object.keys(inp.params).forEach(function (pid) {
        paramValues[pid] = clampParam(defs[pid], inp.params[pid])
      })
    }

    applyLook(paramValues, bundle, inp.look)
    var appliedExpr = applyExpressionParams(
      paramValues,
      bundle,
      inp.expression || inp.expressions,
      inp.expressionWeights,
    )
    var visemeId = inp.viseme
    if (!visemeId && inp.speech != null) {
      visemeId = mapSpeechToViseme(bundle, inp.speech)
    }
    var viseme = applyViseme(paramValues, bundle, visemeId)

    var keyformBones = Object.create(null)
    var keyformVerts = Object.create(null)
    var keyformDeformers = Object.create(null)
    Object.keys(defs).forEach(function (pid) {
      var kf = sampleKeyforms(defs[pid].keyforms, paramValues[pid] != null ? paramValues[pid] : 0)
      Object.keys(kf.bones || {}).forEach(function (boneId) {
        if (!keyformBones[boneId]) keyformBones[boneId] = {}
        var delta = kf.bones[boneId]
        Object.keys(delta).forEach(function (prop) {
          keyformBones[boneId][prop] = (keyformBones[boneId][prop] || 0) + delta[prop]
        })
      })
      Object.keys(kf.verts || {}).forEach(function (partId) {
        if (!keyformVerts[partId]) keyformVerts[partId] = kf.verts[partId]
        else {
          var merged = keyformVerts[partId]
          var add = kf.verts[partId]
          for (var vi = 0; vi < add.length; vi++) {
            if (!merged[vi]) merged[vi] = [0, 0]
            merged[vi][0] += add[vi][0]
            merged[vi][1] += add[vi][1]
          }
        }
      })
      Object.keys(kf.deformers || {}).forEach(function (did) {
        var pts = kf.deformers[did] && kf.deformers[did].points
        if (!pts || !pts.length) return
        var prev = keyformDeformers[did] && keyformDeformers[did].points
        keyformDeformers[did] = { points: addDeformerPoints(prev, pts) }
      })
    })

    applyBinds(locals, partScale, paramValues, bundle)
    Object.keys(keyformBones).forEach(function (boneId) {
      if (locals[boneId]) applyBoneDelta(locals[boneId], keyformBones[boneId])
    })

    var bindWorld = computeWorld(bones, restLocals(bones))
    var boneIds = Object.create(null)
    Object.keys(locals).forEach(function (id) {
      boneIds[id] = true
    })

    var physicsState = applyPhysics(bundle, locals, paramValues, bindWorld, inp)
    var world = computeWorld(bones, locals)

    var partOut = Object.create(null)
    for (var pj = 0; pj < parts.length; pj++) {
      var part = parts[pj]
      var scale = partScale[part.id] || { x: 1, y: 1 }
      var entry = {
        scaleX: scale.x,
        scaleY: scale.y,
        clip: part.clip || null,
      }
      if (isSkinnedPart(part)) {
        var built = meshInfluences(part, boneIds)
        var deformed = applyDeformers(part.id, built.verts, bundle, keyformDeformers)
        if (keyformVerts[part.id]) {
          for (var kv = 0; kv < deformed.length; kv++) {
            var off = keyformVerts[part.id][kv]
            if (!off) continue
            deformed[kv] = {
              lx: deformed[kv].lx + off[0],
              ly: deformed[kv].ly + off[1],
              u: deformed[kv].u,
              v: deformed[kv].v,
            }
          }
        }
        var bindLocals = captureBindLocals(built.influences, deformed, bindWorld)
        entry.verts = skinVerts(bindLocals, world)
        entry.uvs = deformed.map(function (vt) {
          return [vt.u, vt.v]
        })
        entry.indices = meshIndices(part, deformed.length)
        entry.bindVerts = deformed.map(function (vt) {
          return { x: vt.lx, y: vt.ly }
        })
      }
      partOut[part.id] = entry
    }

    var boneOut = Object.create(null)
    Object.keys(locals).forEach(function (id) {
      boneOut[id] = {
        x: locals[id].x,
        y: locals[id].y,
        rotation: locals[id].rotation,
        affine: world[id] || identityAffine(),
      }
    })

    return {
      params: paramValues,
      bones: boneOut,
      parts: partOut,
      expressions: appliedExpr,
      viseme: viseme,
      physics: physicsState,
      motion: motionName || null,
      time: time,
    }
  }

  function validateBundle(bundle) {
    if (!bundle || typeof bundle !== 'object') {
      throw new Error('PocketActor2D: model bundle 无效')
    }
    var m = bundle.manifest
    if (!m || m.format !== 'sepzap-2d-actor' || m.version !== 1) {
      throw new Error('PocketActor2D: 需要 manifest.format=sepzap-2d-actor version=1')
    }
    if (!bundle.rig || !bundle.rig.bones || !bundle.rig.parts) {
      throw new Error('PocketActor2D: rig.bones / rig.parts 缺失')
    }
    return bundle
  }

  global.PocketActor2DPose = {
    evaluate: evaluate,
    validateBundle: validateBundle,
    listMotions: listMotions,
    firstLoopingMotion: firstLoopingMotion,
    listParams: listParams,
    listExpressions: listExpressions,
    listVisemes: listVisemes,
    mapSpeechToViseme: mapSpeechToViseme,
    paramsByRole: paramsByRole,
    tapMotionName: tapMotionName,
    sampleKeys: sampleKeys,
    pointInPoly: pointInPoly,
    clipContains: function (bundle, pose, partId, point) {
      var locals = restLocals(bundle.rig.bones)
      Object.keys(pose.bones || {}).forEach(function (id) {
        if (locals[id]) {
          locals[id].x = pose.bones[id].x
          locals[id].y = pose.bones[id].y
          locals[id].rotation = pose.bones[id].rotation
        }
      })
      var world = Object.create(null)
      Object.keys(pose.bones || {}).forEach(function (id) {
        world[id] = pose.bones[id].affine
      })
      return clipContains(bundle, world, locals, partId, point)
    },
    DEFAULT_PHYSICS_DT: DEFAULT_PHYSICS_DT,
    mat2Apply: mat2Apply,
    mat2Mul: mat2Mul,
    isSkinnedPart: isSkinnedPart,
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
`;export{t as n,n as t};