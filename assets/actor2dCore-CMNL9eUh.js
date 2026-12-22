import{r as e}from"./rolldown-runtime-BWaJ3C7D.js";var t=e({default:()=>n}),n=`/**
 * Sepzok 2D Actor runtime — draws PocketActor2DPose.evaluate (WebGL / Three ortho).
 * Requires THREE + PocketActor2DPose. Optional PocketActor2DSamples.
 * Load via ensure_asset_module({ id: 'actor2d-core' }) → lib/actor2dCore.js
 */
;(function (global) {
  var DEG = Math.PI / 180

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
        var t = (time - a[0]) / span
        return lerp(a[1], b[1], t)
      }
    }
    return last[1]
  }

  function poseLib() {
    if (!global.PocketActor2DPose) {
      throw new Error('PocketActor2D: 需要先加载 actor2dPose.js')
    }
    return global.PocketActor2DPose
  }

  function isGridPart(part) {
    if (global.PocketActor2DPose && typeof global.PocketActor2DPose.isSkinnedPart === 'function') {
      return global.PocketActor2DPose.isSkinnedPart(part)
    }
    return !!(part.mesh && (part.mesh.verts || (part.mesh.cols >= 1 && part.mesh.rows >= 1)))
  }

  function validatePartMesh(part) {
    if (part.mesh && Array.isArray(part.mesh.verts) && part.mesh.verts.length >= 3) {
      if (part.mesh.weights && part.mesh.weights.length !== part.mesh.verts.length) {
        throw new Error(
          'PocketActor2D: part「' + part.id + '」mesh.weights 长度应为 ' + part.mesh.verts.length,
        )
      }
      return
    }
    var cols = part.mesh.cols | 0
    var rows = part.mesh.rows | 0
    if (cols < 1 || rows < 1 || cols > 32 || rows > 32) {
      throw new Error(
        'PocketActor2D: part「' +
          part.id +
          '」mesh.cols/rows 须在 1..32',
      )
    }
    if (part.mesh.weights) {
      var expect = (cols + 1) * (rows + 1)
      if (!Array.isArray(part.mesh.weights) || part.mesh.weights.length !== expect) {
        throw new Error(
          'PocketActor2D: part「' +
            part.id +
            '」mesh.weights 长度应为 ' +
            expect,
        )
      }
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
    var level = m.meshLevel || 'none'
    if (level !== 'none' && level !== 'grid') {
      throw new Error('PocketActor2D: 未知 meshLevel「' + level + '」')
    }
    if (!bundle.rig || !bundle.rig.bones || !bundle.rig.parts) {
      throw new Error('PocketActor2D: rig.bones / rig.parts 缺失')
    }
    if (!bundle.textures || typeof bundle.textures !== 'object') {
      throw new Error('PocketActor2D: textures 缺失')
    }
    var gridParts = 0
    for (var pi = 0; pi < bundle.rig.parts.length; pi++) {
      if (isGridPart(bundle.rig.parts[pi])) {
        validatePartMesh(bundle.rig.parts[pi])
        gridParts++
      }
    }
    if (level === 'grid' && gridParts < 1) {
      throw new Error('PocketActor2D: meshLevel=grid 需要至少一个带 mesh.cols/rows 的 part')
    }
    return bundle
  }

  function resolveModel(model) {
    if (typeof model === 'string') {
      if (global.PocketActor2DSamples && typeof global.PocketActor2DSamples.get === 'function') {
        return validateBundle(global.PocketActor2DSamples.get(model))
      }
      throw new Error(
        'PocketActor2D: 样例「' +
          model +
          '」需要先加载 actor2dSample；或直接传入 bundle 对象',
      )
    }
    return validateBundle(model)
  }

  function listMotions(bundle) {
    if (!bundle.motions) return []
    return Object.keys(bundle.motions)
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

  function boneAffinesFromNodes(boneNodes) {
    var out = Object.create(null)
    Object.keys(boneNodes).forEach(function (id) {
      var bone = boneNodes[id]
      bone.updateMatrixWorld(true)
      var m = bone.matrixWorld.elements
      out[id] = { a: m[0], b: m[1], c: m[4], d: m[5], tx: m[12], ty: m[13] }
    })
    return out
  }

  function buildGridInfluences(part, boneIds) {
    var cols = part.mesh.cols | 0
    var rows = part.mesh.rows | 0
    var count = (cols + 1) * (rows + 1)
    var verts = []
    for (var ry = 0; ry <= rows; ry++) {
      for (var cx = 0; cx <= cols; cx++) {
        var u = cx / cols
        var v = ry / rows
        verts.push({
          lx: (u - part.originX) * part.width,
          ly: (part.originY - v) * part.height,
        })
      }
    }
    var influences = []
    if (Array.isArray(part.mesh.weights)) {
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
          if (!Number.isFinite(w) || w < 0) {
            throw new Error('PocketActor2D: part「' + part.id + '」权重无效')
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
    return { verts: verts, influences: influences, cols: cols, rows: rows }
  }

  function captureBindInfluenceLocals(influences, verts, bindAffines) {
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

  function createFreeGeometry(part) {
    var verts = part.mesh.verts
    var uvs = part.mesh.uvs || []
    var geo = new THREE.BufferGeometry()
    var pos = new Float32Array(verts.length * 3)
    var uv = new Float32Array(verts.length * 2)
    for (var i = 0; i < verts.length; i++) {
      pos[i * 3] = verts[i][0]
      pos[i * 3 + 1] = verts[i][1]
      pos[i * 3 + 2] = 0
      var pair = uvs[i] || [0.5, 0.5]
      uv[i * 2] = pair[0]
      uv[i * 2 + 1] = 1 - pair[1]
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    if (part.mesh.indices && part.mesh.indices.length) {
      geo.setIndex(part.mesh.indices.slice())
    }
    return geo
  }

  function createGridGeometry(cols, rows, verts, cutout) {
    var geo = new THREE.BufferGeometry()
    var pos = new Float32Array(verts.length * 3)
    var uv = new Float32Array(verts.length * 2)
    for (var i = 0; i < verts.length; i++) {
      pos[i * 3] = verts[i].lx
      pos[i * 3 + 1] = verts[i].ly
      pos[i * 3 + 2] = 0
      var cx = i % (cols + 1)
      var ry = (i / (cols + 1)) | 0
      uv[i * 2] = cx / cols
      uv[i * 2 + 1] = 1 - ry / rows
    }
    var idx = []
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        if (!gridCellTouchesCutout(cutout, x, y, cols, rows)) continue
        var i0 = y * (cols + 1) + x
        var i1 = i0 + 1
        var i2 = i0 + (cols + 1)
        var i3 = i2 + 1
        idx.push(i0, i2, i1, i1, i2, i3)
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setIndex(idx)
    return geo
  }

  function skinGridPart(state, boneAffines) {
    var pos = state.geometry.attributes.position.array
    for (var vi = 0; vi < state.bindLocals.length; vi++) {
      var locals = state.bindLocals[vi]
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
      wx /= wSum
      wy /= wSum
      pos[vi * 3] = wx
      pos[vi * 3 + 1] = wy
      state.bounds.minX = Math.min(state.bounds.minX, wx)
      state.bounds.maxX = Math.max(state.bounds.maxX, wx)
      state.bounds.minY = Math.min(state.bounds.minY, wy)
      state.bounds.maxY = Math.max(state.bounds.maxY, wy)
    }
    state.geometry.attributes.position.needsUpdate = true
    state.geometry.computeBoundingSphere()
  }

  function cutoutPoints(part) {
    if (part.cutout && part.cutout.length >= 3) return part.cutout
    return null
  }

  function polyArea(pts) {
    var area = 0
    for (var i = 0; i < pts.length; i++) {
      var j = (i + 1) % pts.length
      area += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]
    }
    return area / 2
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

  function segmentsCross(a, b, c, d) {
    var d1x = b[0] - a[0]
    var d1y = b[1] - a[1]
    var d2x = d[0] - c[0]
    var d2y = d[1] - c[1]
    var den = d1x * d2y - d1y * d2x
    if (Math.abs(den) < 1e-12) return false
    var s = ((c[0] - a[0]) * d2y - (c[1] - a[1]) * d2x) / den
    var t = ((c[0] - a[0]) * d1y - (c[1] - a[1]) * d1x) / den
    return s >= -1e-9 && s <= 1 + 1e-9 && t >= -1e-9 && t <= 1 + 1e-9
  }

  function uvInsideCutout(cutout, u, v) {
    if (!cutout || cutout.length < 3) return true
    return pointInPoly(cutout, [u, v])
  }

  function gridCellTouchesCutout(cutout, cx, cy, cols, rows) {
    if (!cutout || cutout.length < 3) return true
    if (cols < 1 || rows < 1) return true
    var u0 = cx / cols
    var u1 = (cx + 1) / cols
    var v0 = cy / rows
    var v1 = (cy + 1) / rows
    var samples = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
      [(u0 + u1) / 2, (v0 + v1) / 2],
    ]
    var si
    for (si = 0; si < samples.length; si++) {
      if (pointInPoly(cutout, samples[si])) return true
    }
    var box = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ]
    var i
    for (i = 0; i < cutout.length; i++) {
      var p = cutout[i]
      if (p[0] >= u0 - 1e-9 && p[0] <= u1 + 1e-9 && p[1] >= v0 - 1e-9 && p[1] <= v1 + 1e-9) {
        return true
      }
      var q = cutout[(i + 1) % cutout.length]
      var e
      for (e = 0; e < 4; e++) {
        if (segmentsCross(p, q, box[e], box[(e + 1) % 4])) return true
      }
    }
    return false
  }

  function pointInTri(p, a, b, c) {
    var v0x = b[0] - a[0]
    var v0y = b[1] - a[1]
    var v1x = c[0] - a[0]
    var v1y = c[1] - a[1]
    var v2x = p[0] - a[0]
    var v2y = p[1] - a[1]
    var den = v0x * v1y - v1x * v0y
    if (Math.abs(den) < 1e-10) return false
    var v = (v2x * v1y - v1x * v2y) / den
    var w = (v0x * v2y - v2x * v0y) / den
    var u = 1 - v - w
    return u >= -1e-6 && v >= -1e-6 && w >= -1e-6
  }

  function isEar(pts, idx, k, sign) {
    var n = idx.length
    var i0 = idx[(k + n - 1) % n]
    var i1 = idx[k]
    var i2 = idx[(k + 1) % n]
    var a = pts[i0]
    var b = pts[i1]
    var c = pts[i2]
    var cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (cross * sign <= 1e-10) return false
    for (var t = 0; t < n; t++) {
      if (t === (k + n - 1) % n || t === k || t === (k + 1) % n) continue
      if (pointInTri(pts[idx[t]], a, b, c)) return false
    }
    return true
  }

  function earClip(pts) {
    if (!pts || pts.length < 3) {
      throw new Error('PocketActor2D: cutout 至少 3 个点')
    }
    var idx = []
    var i
    for (i = 0; i < pts.length; i++) idx.push(i)
    var sign = polyArea(pts) >= 0 ? 1 : -1
    var tris = []
    var guard = 0
    while (idx.length > 3 && guard < pts.length * pts.length) {
      guard += 1
      var found = false
      for (var k = 0; k < idx.length; k++) {
        if (!isEar(pts, idx, k, sign)) continue
        tris.push([idx[(k + idx.length - 1) % idx.length], idx[k], idx[(k + 1) % idx.length]])
        idx.splice(k, 1)
        found = true
        break
      }
      if (!found) {
        throw new Error('PocketActor2D: cutout 轮廓交叉或无法剖分')
      }
    }
    if (idx.length === 3) tris.push([idx[0], idx[1], idx[2]])
    return tris
  }

  function createCutoutGeometry(part) {
    var pts = cutoutPoints(part)
    var tris = earClip(pts)
    var ox = part.originX != null ? part.originX : 0.5
    var oy = part.originY != null ? part.originY : 0.5
    var pos = new Float32Array(pts.length * 3)
    var uv = new Float32Array(pts.length * 2)
    var vi
    for (vi = 0; vi < pts.length; vi++) {
      var u = pts[vi][0]
      var v = pts[vi][1]
      pos[vi * 3] = (u - ox) * part.width
      pos[vi * 3 + 1] = (oy - v) * part.height
      pos[vi * 3 + 2] = 0
      uv[vi * 2] = u
      uv[vi * 2 + 1] = 1 - v
    }
    var index = []
    for (vi = 0; vi < tris.length; vi++) {
      index.push(tris[vi][0], tris[vi][1], tris[vi][2])
    }
    var geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setIndex(index)
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    return geo
  }

  function createPartMesh(part, textureUrl, loader) {
    return new Promise(function (resolve, reject) {
      loader.load(
        textureUrl,
        function (tex) {
          if (THREE.SRGBColorSpace != null) tex.colorSpace = THREE.SRGBColorSpace
          else if (THREE.sRGBEncoding != null) tex.encoding = THREE.sRGBEncoding
          tex.minFilter = THREE.LinearFilter
          tex.magFilter = THREE.LinearFilter
          var mat = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
          var cutout = cutoutPoints(part)
          var geo = cutout ? createCutoutGeometry(part) : new THREE.PlaneGeometry(part.width, part.height)
          var mesh = new THREE.Mesh(geo, mat)
          if (!cutout) {
            mesh.position.x = (0.5 - part.originX) * part.width
            mesh.position.y = (part.originY - 0.5) * part.height
          }
          mesh.renderOrder = part.depth || 0
          resolve({ mesh: mesh, skin: null })
        },
        undefined,
        function (err) {
          reject(
            new Error(
              'PocketActor2D: 贴图加载失败 ' +
                part.texture +
                ' — ' +
                (err && err.message ? err.message : String(err)),
            ),
          )
        },
      )
    })
  }

  function createGridPartMesh(part, textureUrl, loader, boneNodes) {
    return new Promise(function (resolve, reject) {
      loader.load(
        textureUrl,
        function (tex) {
          if (THREE.SRGBColorSpace != null) tex.colorSpace = THREE.SRGBColorSpace
          else if (THREE.sRGBEncoding != null) tex.encoding = THREE.sRGBEncoding
          tex.minFilter = THREE.LinearFilter
          tex.magFilter = THREE.LinearFilter
          var mat = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
          var built = part.mesh && part.mesh.verts
            ? {
                verts: part.mesh.verts.map(function (vt) {
                  return { lx: vt[0], ly: vt[1] }
                }),
                cols: 1,
                rows: 1,
              }
            : buildGridInfluences(part, boneNodes)
          var geo = part.mesh && part.mesh.verts
            ? createFreeGeometry(part)
            : createGridGeometry(built.cols, built.rows, built.verts, cutoutPoints(part))
          var mesh = new THREE.Mesh(geo, mat)
          mesh.renderOrder = part.depth || 0
          resolve({
            mesh: mesh,
            skin: {
              geometry: geo,
              bindLocals: null,
              part: part,
              built: built,
              bounds: { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
            },
          })
        },
        undefined,
        function (err) {
          reject(
            new Error(
              'PocketActor2D: 贴图加载失败 ' +
                part.texture +
                ' — ' +
                (err && err.message ? err.message : String(err)),
            ),
          )
        },
      )
    })
  }

  function create(opts) {
    var Pose = poseLib()
    if (typeof THREE === 'undefined') {
      throw new Error('PocketActor2D: 需要 THREE（lib/three.min.js）')
    }
    var canvas = opts && opts.canvas
    if (!canvas || !canvas.getContext) {
      throw new Error('PocketActor2D: 需要 canvas 元素')
    }
    var bundle = resolveModel(opts && opts.model)
    var manifest = bundle.manifest
    var designW = (manifest.canvas && manifest.canvas.width) || 512
    var designH = (manifest.canvas && manifest.canvas.height) || 512

    var renderer
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      })
    } catch (e) {
      throw new Error(
        'PocketActor2D: WebGL 初始化失败 — ' + (e && e.message ? e.message : String(e)),
      )
    }
    if (!renderer.getContext()) {
      throw new Error('PocketActor2D: WebGL 上下文不可用')
    }
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x000000, 0)

    var scene = new THREE.Scene()
    var camera = new THREE.OrthographicCamera(-designW / 2, designW / 2, designH / 2, -designH / 2, 0.1, 2000)
    camera.position.z = 500

    var root = new THREE.Group()
    scene.add(root)

    var boneNodes = Object.create(null)
    var boneBase = Object.create(null)
    var partMeshes = Object.create(null)
    var partSkins = Object.create(null)
    var partBaseScale = Object.create(null)
    var paramValues = Object.create(null)
    var paramDefs = bundle.params || {}
    var hitAreaMap = Object.create(null)
    if (bundle.hitareas && bundle.hitareas.areas) {
      for (var hi = 0; hi < bundle.hitareas.areas.length; hi++) {
        var ha = bundle.hitareas.areas[hi]
        hitAreaMap[ha.part] = ha.id
      }
    }

    var bones = bundle.rig.bones
    for (var bi = 0; bi < bones.length; bi++) {
      var b = bones[bi]
      var node = new THREE.Group()
      node.position.set(b.x || 0, b.y || 0, 0)
      node.rotation.z = (b.rotation || 0) * DEG
      boneNodes[b.id] = node
      boneBase[b.id] = {
        x: b.x || 0,
        y: b.y || 0,
        rotation: b.rotation || 0,
      }
    }
    for (var bj = 0; bj < bones.length; bj++) {
      var bone = bones[bj]
      var g = boneNodes[bone.id]
      if (bone.parent && boneNodes[bone.parent]) {
        boneNodes[bone.parent].add(g)
      } else {
        root.add(g)
      }
    }

    Object.keys(paramDefs).forEach(function (pid) {
      paramValues[pid] = paramDefs[pid].default != null ? paramDefs[pid].default : 0
    })

    var loader = new THREE.TextureLoader()
    var loadParts = bundle.rig.parts.map(function (part) {
      var url = bundle.textures[part.texture]
      if (!url) {
        return Promise.reject(new Error('PocketActor2D: 缺少贴图 ' + part.texture))
      }
      var factory = isGridPart(part)
        ? createGridPartMesh(part, url, loader, boneNodes)
        : createPartMesh(part, url, loader)
      return factory.then(function (result) {
        if (result.skin) {
          root.add(result.mesh)
          partMeshes[part.id] = result.mesh
          partSkins[part.id] = result.skin
        } else {
          var bone = boneNodes[part.bone]
          if (!bone) {
            throw new Error('PocketActor2D: part「' + part.id + '」绑定未知 bone「' + part.bone + '」')
          }
          bone.add(result.mesh)
          partMeshes[part.id] = result.mesh
          partBaseScale[part.id] = { x: 1, y: 1 }
        }
      })
    })

    var motionTime = 0
    var currentMotion = null
    var currentMotionName = ''
    var motionQueueDone = null
    var rafId = 0
    var running = true
    var destroyed = false
    var lookOffsetX = 0
    var lookOffsetY = 0
    var lookAtEnabled = true
    var userOverrides = Object.create(null)
    var currentExpression = ''
    var currentViseme = ''
    var physicsState = null
    var physicsAcc = 0
    var lastPose = null

    function applyParam(pid, raw) {
      var def = paramDefs[pid]
      if (!def) return
      var v = clamp(raw, def.min != null ? def.min : raw, def.max != null ? def.max : raw)
      paramValues[pid] = v
      var binds = def.bind || []
      for (var i = 0; i < binds.length; i++) {
        var bind = binds[i]
        var scale = bind.scale != null ? bind.scale : 1
        var val = v * scale
        if (bind.bone && boneNodes[bind.bone]) {
          var bn = boneNodes[bind.bone]
          var base = boneBase[bind.bone]
          if (bind.prop === 'x') bn.position.x = base.x + val
          else if (bind.prop === 'y') bn.position.y = base.y + val
          else if (bind.prop === 'rotation.z') bn.rotation.z = (base.rotation + val) * DEG
          else if (bind.prop === 'rotation.x') bn.rotation.x = val * DEG
        }
        if (bind.part && partMeshes[bind.part] && !partSkins[bind.part]) {
          var pm = partMeshes[bind.part]
          var bs = partBaseScale[bind.part]
          if (bind.prop === 'scale.x') pm.scale.x = bs.x * val
          else if (bind.prop === 'scale.y') pm.scale.y = bs.y * val
        }
      }
    }

    function applyAllParams() {
      Object.keys(paramValues).forEach(function (pid) {
        applyParam(pid, paramValues[pid])
      })
    }

    function resetBonesToBase() {
      Object.keys(boneNodes).forEach(function (id) {
        var bn = boneNodes[id]
        var base = boneBase[id]
        bn.position.x = base.x
        bn.position.y = base.y
        bn.rotation.z = base.rotation * DEG
        bn.rotation.x = 0
      })
      Object.keys(partMeshes).forEach(function (pid) {
        if (partSkins[pid]) return
        partMeshes[pid].scale.x = partBaseScale[pid].x
        partMeshes[pid].scale.y = partBaseScale[pid].y
      })
      applyAllParams()
    }

    function refreshSkinning() {
      var affines = boneAffinesFromNodes(boneNodes)
      Object.keys(partSkins).forEach(function (pid) {
        var state = partSkins[pid]
        state.bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
        skinGridPart(state, affines)
      })
    }

    function afterPoseUpdate() {
      if (Object.keys(partSkins).length) refreshSkinning()
    }

    function applyPoseToNodes(pose) {
      lastPose = pose
      Object.keys(boneNodes).forEach(function (id) {
        var local = pose.bones && pose.bones[id]
        if (!local) return
        var bn = boneNodes[id]
        bn.position.x = local.x
        bn.position.y = local.y
        bn.rotation.z = local.rotation * DEG
      })
      Object.keys(partMeshes).forEach(function (pid) {
        if (partSkins[pid]) return
        var partPose = pose.parts && pose.parts[pid]
        if (!partPose) return
        partMeshes[pid].scale.x = partPose.scaleX
        partMeshes[pid].scale.y = partPose.scaleY
      })
      Object.keys(pose.params || {}).forEach(function (pid) {
        paramValues[pid] = pose.params[pid]
      })
      Object.keys(partSkins).forEach(function (pid) {
        var partPose = pose.parts && pose.parts[pid]
        if (!partPose || !partPose.verts) return
        var state = partSkins[pid]
        var pos = state.geometry.attributes.position.array
        state.bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
        for (var vi = 0; vi < partPose.verts.length; vi++) {
          var vx = partPose.verts[vi].x
          var vy = partPose.verts[vi].y
          pos[vi * 3] = vx
          pos[vi * 3 + 1] = vy
          state.bounds.minX = Math.min(state.bounds.minX, vx)
          state.bounds.maxX = Math.max(state.bounds.maxX, vx)
          state.bounds.minY = Math.min(state.bounds.minY, vy)
          state.bounds.maxY = Math.max(state.bounds.maxY, vy)
        }
        state.geometry.attributes.position.needsUpdate = true
        state.geometry.computeBoundingSphere()
      })
    }

    function poseInput(extraSteps) {
      var input = {
        motion: currentMotionName || undefined,
        time: motionTime,
        params: userOverrides,
        look: lookAtEnabled ? { x: lookOffsetX, y: lookOffsetY } : null,
        expression: currentExpression || undefined,
        viseme: currentViseme || undefined,
        physicsSteps: extraSteps || 0,
        physicsDt: Pose.DEFAULT_PHYSICS_DT,
        physicsState: physicsState,
      }
      return input
    }

    function applyEvaluated(extraSteps) {
      var pose = Pose.evaluate(bundle, poseInput(extraSteps))
      physicsState = pose.physics
      applyPoseToNodes(pose)
      return pose
    }

    function applyMotionFrame(motion, t) {
      motionTime = t
      applyEvaluated(0)
    }

    function resize() {
      var w = canvas.clientWidth || designW
      var h = canvas.clientHeight || designH
      if (w <= 0 || h <= 0) return
      renderer.setSize(w, h, false)
      var aspect = w / h
      var designAspect = designW / designH
      var viewW, viewH
      if (aspect >= designAspect) {
        viewH = designH
        viewW = designH * aspect
      } else {
        viewW = designW
        viewH = designW / aspect
      }
      camera.left = -viewW / 2
      camera.right = viewW / 2
      camera.top = viewH / 2
      camera.bottom = -viewH / 2
      camera.updateProjectionMatrix()
    }

    function tick(dt) {
      if (destroyed || !running) return
      if (currentMotion) {
        motionTime += dt
        var dur = currentMotion.duration || 1
        if (motionTime >= dur) {
          if (currentMotion.loop) {
            motionTime = motionTime % dur
          } else {
            motionTime = dur
            var done = motionQueueDone
            motionQueueDone = null
            if (done) done()
          }
        }
      }
      var steps = 0
      if (dt > 0 && bundle.physics && bundle.physics.groups && bundle.physics.groups.length) {
        physicsAcc += dt
        var fixed = Pose.DEFAULT_PHYSICS_DT
        while (physicsAcc >= fixed && steps < 4) {
          physicsAcc -= fixed
          steps++
        }
      }
      applyEvaluated(steps)
      renderer.render(scene, camera)
    }

    var lastTs = 0
    function frame(ts) {
      if (destroyed) return
      rafId = global.requestAnimationFrame(frame)
      var dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0
      lastTs = ts
      tick(dt)
    }

    function onVis() {
      running = document.visibilityState !== 'hidden'
      if (running) lastTs = 0
    }
    document.addEventListener('visibilitychange', onVis)

    var readyPromise = Promise.all(loadParts).then(function () {
      var bindAffines = boneAffinesFromNodes(boneNodes)
      Object.keys(partSkins).forEach(function (pid) {
        var state = partSkins[pid]
        if (state.part.mesh && state.part.mesh.verts) {
          state.bindLocals = []
          return
        }
        var built = buildGridInfluences(state.part, boneNodes)
        state.bindLocals = captureBindInfluenceLocals(
          built.influences,
          built.verts,
          bindAffines,
        )
      })
      applyEvaluated(0)
      resize()
      rafId = global.requestAnimationFrame(frame)
    })

    var api = {
      ready: readyPromise,
      listMotions: function () {
        return listMotions(bundle)
      },
      playMotion: function (name, opts) {
        var motion = bundle.motions && bundle.motions[name]
        if (!motion) {
          throw new Error('PocketActor2D: 未知 motion「' + name + '」')
        }
        if (motion.format !== 'pocket-2d-motion') {
          throw new Error('PocketActor2D: motion 格式无效')
        }
        currentMotionName = name
        currentMotion = motion
        motionTime = 0
        motionQueueDone = opts && typeof opts.onDone === 'function' ? opts.onDone : null
        return readyPromise
      },
      stopMotion: function () {
        currentMotion = null
        currentMotionName = ''
        motionTime = 0
        applyEvaluated(0)
      },
      getMotion: function () {
        return currentMotionName
      },
      getMotionDef: function (name) {
        return bundle.motions && bundle.motions[name] ? bundle.motions[name] : null
      },
      firstLoopingMotion: function () {
        return Pose.firstLoopingMotion(bundle)
      },
      tapMotionName: function () {
        return Pose.tapMotionName(bundle)
      },
      listParams: function () {
        return Pose.listParams(bundle)
      },
      listExpressions: function () {
        return Pose.listExpressions(bundle)
      },
      setExpression: function (id) {
        currentExpression = id || ''
        applyEvaluated(0)
      },
      listVisemes: function () {
        return Pose.listVisemes(bundle)
      },
      setViseme: function (id) {
        currentViseme = id || ''
        applyEvaluated(0)
      },
      applySpeech: function (textOrResult) {
        var id = Pose.mapSpeechToViseme(bundle, textOrResult)
        currentViseme = id || ''
        applyEvaluated(0)
        return id
      },
      bindSpeech: function () {
        if (typeof sepzok === 'undefined' || !sepzok.speech || typeof sepzok.speech.listen !== 'function') {
          return Promise.resolve(false)
        }
        return sepzok.speech.listen({
          onPartial: function (result) {
            api.applySpeech(result)
          },
          onFinal: function (result) {
            api.applySpeech(result)
          },
        }).then(function () {
          return true
        })
      },
      tickPhysics: function (steps) {
        applyEvaluated(steps != null ? steps : 1)
      },
      setParam: function (id, value) {
        var def = paramDefs[id]
        userOverrides[id] = clamp(value, def && def.min != null ? def.min : value, def && def.max != null ? def.max : value)
        applyEvaluated(0)
      },
      getParam: function (id) {
        return paramValues[id]
      },
      getPose: function () {
        return applyEvaluated(0)
      },
      lookAt: function (x, y) {
        var lookX = Pose.paramsByRole(bundle, 'lookX')
        var lookY = Pose.paramsByRole(bundle, 'lookY')
        if (!lookX.length && !lookY.length) {
          lookOffsetX = 0
          lookOffsetY = 0
          return
        }
        lookOffsetX = x
        lookOffsetY = y
        applyEvaluated(0)
      },
      setLookAtEnabled: function (on) {
        lookAtEnabled = !!on
      },
      hitTest: function (clientX, clientY) {
        var rect = canvas.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return null
        var ndcX = ((clientX - rect.left) / rect.width) * 2 - 1
        var ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1)
        var viewW = camera.right - camera.left
        var viewH = camera.top - camera.bottom
        var mx = (ndcX * viewW) / 2
        var my = (ndcY * viewH) / 2
        var parts = bundle.rig.parts.slice().sort(function (a, b) {
          return (b.depth || 0) - (a.depth || 0)
        })
        for (var pi = 0; pi < parts.length; pi++) {
          var part = parts[pi]
          var mesh = partMeshes[part.id]
          if (!mesh) continue
          var skin = partSkins[part.id]
          if (skin && skin.bounds.minX <= skin.bounds.maxX) {
            if (mx >= skin.bounds.minX && mx <= skin.bounds.maxX && my >= skin.bounds.minY && my <= skin.bounds.maxY) {
              return hitAreaMap[part.id] || part.id
            }
            continue
          }
          var cut = cutoutPoints(part)
          if (cut) {
            var local = mesh.worldToLocal(new THREE.Vector3(mx, my, 0))
            var ox = part.originX != null ? part.originX : 0.5
            var oy = part.originY != null ? part.originY : 0.5
            var u = ox + local.x / (part.width || 1)
            var v = oy - local.y / (part.height || 1)
            if (pointInPoly(cut, [u, v])) return hitAreaMap[part.id] || part.id
            continue
          }
          var wp = new THREE.Vector3()
          mesh.getWorldPosition(wp)
          var hw = (part.width * mesh.scale.x) / 2
          var hh = (part.height * mesh.scale.y) / 2
          if (mx >= wp.x - hw && mx <= wp.x + hw && my >= wp.y - hh && my <= wp.y + hh) {
            return hitAreaMap[part.id] || part.id
          }
        }
        return null
      },
      resize: resize,
      tick: tick,
      destroy: function () {
        if (destroyed) return
        destroyed = true
        running = false
        if (rafId) global.cancelAnimationFrame(rafId)
        document.removeEventListener('visibilitychange', onVis)
        Object.keys(partMeshes).forEach(function (pid) {
          var mesh = partMeshes[pid]
          if (mesh.geometry) mesh.geometry.dispose()
          if (mesh.material && mesh.material.map) mesh.material.map.dispose()
          if (mesh.material) mesh.material.dispose()
        })
        renderer.dispose()
      },
      getManifest: function () {
        return manifest
      },
    }

    return api
  }

  global.PocketActor2D = {
    create: create,
    evaluate: function (bundle, input) {
      return poseLib().evaluate(validateBundle(bundle), input)
    },
    firstLoopingMotion: function (bundle) {
      return poseLib().firstLoopingMotion(validateBundle(bundle))
    },
    listParams: function (bundle) {
      return poseLib().listParams(validateBundle(bundle))
    },
    listExpressions: function (bundle) {
      return poseLib().listExpressions(validateBundle(bundle))
    },
    listVisemes: function (bundle) {
      return poseLib().listVisemes(validateBundle(bundle))
    },
    mapSpeechToViseme: function (bundle, input) {
      return poseLib().mapSpeechToViseme(validateBundle(bundle), input)
    },
    validateBundle: validateBundle,
    listMotions: function (bundle) {
      return listMotions(validateBundle(bundle))
    },
    getSample: function (id) {
      if (!global.PocketActor2DSamples) {
        throw new Error('PocketActor2D: 样例未加载（需 actor2dSample.generated.js）')
      }
      return global.PocketActor2DSamples.get(id)
    },
    listSamples: function () {
      if (!global.PocketActor2DSamples) return []
      return global.PocketActor2DSamples.list()
    },
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
`;export{t as n,n as t};