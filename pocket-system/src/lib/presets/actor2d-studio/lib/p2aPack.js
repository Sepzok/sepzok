/**
 * sepzap-2d-actor pack helpers (studio): Level A + Level B grid mesh/weights.
 */
;(function (global) {
  function sanitizeId(name) {
    var base = String(name || 'part')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_\-]/g, '_')
      .replace(/^_+|_+$/g, '')
    if (!base) base = 'part'
    if (/^[0-9]/.test(base)) base = 'p_' + base
    return base
  }

  function uniqueId(base, used) {
    var id = sanitizeId(base)
    if (!used[id]) return id
    var n = 2
    while (used[id + '_' + n]) n += 1
    return id + '_' + n
  }

  function defaultState() {
    return {
      name: '未命名角色',
      canvas: { width: 512, height: 512 },
      layers: [],
      bones: [{ id: 'root', parent: null, x: 0, y: 0, rotation: 0 }],
      parts: [],
      selectedBoneId: 'root',
      brushBoneId: 'root',
      brushSize: 0.18,
      nextId: 1,
    }
  }

  function boneById(state, id) {
    for (var i = 0; i < state.bones.length; i++) {
      if (state.bones[i].id === id) return state.bones[i]
    }
    return null
  }

  function partById(state, id) {
    for (var i = 0; i < state.parts.length; i++) {
      if (state.parts[i].id === id) return state.parts[i]
    }
    return null
  }

  function layerById(state, id) {
    for (var i = 0; i < state.layers.length; i++) {
      if (state.layers[i].id === id) return state.layers[i]
    }
    return null
  }

  function vertexCount(cols, rows) {
    return (cols + 1) * (rows + 1)
  }

  function cloneWeightEntry(entry) {
    if (!entry || !entry.length) return [{ bone: 'root', w: 1 }]
    return entry.map(function (e) {
      return { bone: e.bone, w: e.w }
    })
  }

  function defaultWeights(cols, rows, boneId) {
    var n = vertexCount(cols, rows)
    var out = []
    for (var i = 0; i < n; i++) {
      out.push([{ bone: boneId, w: 1 }])
    }
    return out
  }

  function normalizeWeightEntry(entry) {
    if (!entry || !entry.length) return [{ bone: 'root', w: 1 }]
    var sum = 0
    for (var i = 0; i < entry.length; i++) sum += entry[i].w || 0
    if (sum <= 0) return [{ bone: entry[0].bone || 'root', w: 1 }]
    return entry.map(function (e) {
      return { bone: e.bone, w: (e.w || 0) / sum }
    })
  }

  function weightForBone(entry, boneId) {
    if (!entry) return 0
    for (var i = 0; i < entry.length; i++) {
      if (entry[i].bone === boneId) return entry[i].w || 0
    }
    return 0
  }

  function blendWeightToward(entry, boneId, amount) {
    var norm = normalizeWeightEntry(entry)
    var cur = weightForBone(norm, boneId)
    var target = Math.max(0, Math.min(1, amount))
    var next = cur + (target - cur) * 0.65
    var rest = 1 - next
    var others = []
    var otherSum = 0
    for (var i = 0; i < norm.length; i++) {
      if (norm[i].bone === boneId) continue
      others.push(norm[i])
      otherSum += norm[i].w
    }
    var out = [{ bone: boneId, w: next }]
    if (!others.length) return out
    for (var j = 0; j < others.length; j++) {
      var share = otherSum > 0 ? (others[j].w / otherSum) * rest : rest / others.length
      out.push({ bone: others[j].bone, w: share })
    }
    return normalizeWeightEntry(out)
  }

  function resizeWeights(weights, oldCols, oldRows, newCols, newRows, fallbackBone) {
    var out = defaultWeights(newCols, newRows, fallbackBone)
    if (!weights || !weights.length) return out
    for (var ry = 0; ry <= newRows; ry++) {
      for (var cx = 0; cx <= newCols; cx++) {
        var u = newCols > 0 ? cx / newCols : 0
        var v = newRows > 0 ? ry / newRows : 0
        var ocx = Math.round(u * oldCols)
        var ory = Math.round(v * oldRows)
        var oi = ory * (oldCols + 1) + ocx
        out[ry * (newCols + 1) + cx] = cloneWeightEntry(
          weights[oi] || [{ bone: fallbackBone, w: 1 }],
        )
      }
    }
    return out
  }

  function ensurePartMesh(part) {
    if (!part.mesh) {
      part.mesh = {
        enabled: false,
        cols: 4,
        rows: 4,
        weights: defaultWeights(4, 4, part.bone),
      }
    }
    if (!part.mesh.weights) {
      part.mesh.weights = defaultWeights(part.mesh.cols || 4, part.mesh.rows || 4, part.bone)
    }
    return part.mesh
  }

  function setMeshEnabled(part, enabled) {
    var mesh = ensurePartMesh(part)
    mesh.enabled = !!enabled
    if (enabled && (!mesh.weights || mesh.weights.length !== vertexCount(mesh.cols, mesh.rows))) {
      mesh.weights = defaultWeights(mesh.cols, mesh.rows, part.bone)
    }
  }

  function setMeshSize(part, cols, rows) {
    var mesh = ensurePartMesh(part)
    var nc = Math.max(1, Math.min(32, cols | 0))
    var nr = Math.max(1, Math.min(32, rows | 0))
    if (nc === mesh.cols && nr === mesh.rows) return
    mesh.weights = resizeWeights(mesh.weights, mesh.cols || 1, mesh.rows || 1, nc, nr, part.bone)
    mesh.cols = nc
    mesh.rows = nr
  }

  function paintMeshWeights(part, brushBone, nx, ny, radius, strength) {
    var mesh = ensurePartMesh(part)
    if (!mesh.enabled) return
    var cols = mesh.cols | 0
    var rows = mesh.rows | 0
    if (!mesh.weights || mesh.weights.length !== vertexCount(cols, rows)) {
      mesh.weights = defaultWeights(cols, rows, part.bone)
    }
    var px = Math.max(0, Math.min(1, nx))
    var py = Math.max(0, Math.min(1, ny))
    var rad = Math.max(0.02, radius || 0.15)
    var power = Math.max(0.05, Math.min(1, strength || 0.5))
    for (var ry = 0; ry <= rows; ry++) {
      for (var cx = 0; cx <= cols; cx++) {
        var vx = cols > 0 ? cx / cols : 0
        var vy = rows > 0 ? ry / rows : 0
        if (!uvInsideCutout(part.cutout, vx, vy)) continue
        var dx = vx - px
        var dy = vy - py
        var dist = Math.sqrt(dx * dx + dy * dy)
        if (dist > rad) continue
        var t = 1 - dist / rad
        var vi = ry * (cols + 1) + cx
        mesh.weights[vi] = blendWeightToward(mesh.weights[vi], brushBone, power * t)
      }
    }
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

  function gridVertTouchesCutout(cutout, cx, ry, cols, rows) {
    if (!cutout || cutout.length < 3) return true
    if (uvInsideCutout(cutout, cols > 0 ? cx / cols : 0, rows > 0 ? ry / rows : 0)) return true
    var cells = [
      [cx - 1, ry - 1],
      [cx, ry - 1],
      [cx - 1, ry],
      [cx, ry],
    ]
    var k
    for (k = 0; k < cells.length; k++) {
      var cxi = cells[k][0]
      var ryi = cells[k][1]
      if (cxi < 0 || ryi < 0 || cxi >= cols || ryi >= rows) continue
      if (gridCellTouchesCutout(cutout, cxi, ryi, cols, rows)) return true
    }
    return false
  }

  function hasGridParts(state) {
    for (var i = 0; i < state.parts.length; i++) {
      var m = state.parts[i].mesh
      if (m && m.enabled && m.cols >= 1 && m.rows >= 1) return true
    }
    return false
  }

  function defaultMotions() {
    return {
      idle: {
        format: 'pocket-2d-motion',
        version: 1,
        duration: 2,
        loop: true,
        tracks: [
          { target: 'bone', id: 'root', prop: 'y', keys: [[0, 0], [1, 3], [2, 0]] },
        ],
      },
      tap: {
        format: 'pocket-2d-motion',
        version: 1,
        duration: 0.35,
        loop: false,
        tracks: [
          { target: 'bone', id: 'root', prop: 'y', keys: [[0, 0], [0.12, -8], [0.35, 0]] },
        ],
      },
    }
  }

  function defaultParams(bones) {
    var hasHead = false
    for (var i = 0; i < bones.length; i++) {
      if (bones[i].id === 'head') hasHead = true
    }
    if (!hasHead) return {}
    return {
      AngleX: {
        min: -25,
        max: 25,
        default: 0,
        role: 'lookX',
        bind: [{ bone: 'head', prop: 'rotation.z', scale: 1 }],
      },
      AngleY: {
        min: -18,
        max: 18,
        default: 0,
        role: 'lookY',
        bind: [{ bone: 'head', prop: 'x', scale: 0.35 }],
      },
    }
  }

  function defaultHitareas(parts) {
    var areas = []
    for (var i = 0; i < parts.length; i++) {
      areas.push({ id: parts[i].id, part: parts[i].id })
    }
    return { areas: areas }
  }

  function defaultCutout() {
    return [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]
  }

  function normalizeCutout(points) {
    if (!points || !points.length) return null
    if (points.length < 3 || points.length > 24) {
      throw new Error('轮廓至少 3 个点，最多 24 个')
    }
    var out = []
    for (var i = 0; i < points.length; i++) {
      var p = points[i]
      var u = Number(p[0] != null ? p[0] : p.u)
      var v = Number(p[1] != null ? p[1] : p.v)
      if (!Number.isFinite(u) || !Number.isFinite(v)) {
        throw new Error('轮廓点无效')
      }
      out.push([Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v))])
    }
    return out
  }

  function exportPartMesh(part) {
    if (!part.mesh || !part.mesh.enabled) return null
    if (part.mesh.verts && part.mesh.verts.length >= 3) {
      var free = {
        verts: part.mesh.verts,
        indices: part.mesh.indices || [],
        uvs: part.mesh.uvs || [],
      }
      if (part.mesh.weights) free.weights = part.mesh.weights.map(cloneWeightEntry)
      return free
    }
    var cols = part.mesh.cols | 0
    var rows = part.mesh.rows | 0
    if (cols < 1 || rows < 1) return null
    var mesh = { cols: cols, rows: rows }
    if (part.mesh.weights && part.mesh.weights.length === vertexCount(cols, rows)) {
      mesh.weights = part.mesh.weights.map(cloneWeightEntry)
    }
    return mesh
  }

  function stateToBundle(state) {
    var textures = Object.create(null)
    for (var i = 0; i < state.layers.length; i++) {
      var layer = state.layers[i]
      textures['textures/' + layer.id + '.png'] = layer.dataUrl
    }
    var grid = hasGridParts(state)
    var parts = state.parts.map(function (part) {
      var layer = layerById(state, part.layerId)
      var out = {
        id: part.id,
        bone: part.bone,
        texture: 'textures/' + (layer ? layer.id : part.layerId) + '.png',
        width: part.width,
        height: part.height,
        originX: part.originX != null ? part.originX : 0.5,
        originY: part.originY != null ? part.originY : 0.5,
        depth: part.depth != null ? part.depth : 0,
      }
      var mesh = exportPartMesh(part)
      if (mesh) out.mesh = mesh
      if (part.cutout && part.cutout.length >= 3) {
        out.cutout = normalizeCutout(part.cutout)
      }
      return out
    })
    parts.sort(function (a, b) {
      return (a.depth || 0) - (b.depth || 0)
    })
    return {
      manifest: {
        format: 'sepzap-2d-actor',
        version: 1,
        name: state.name || '未命名角色',
        meshLevel: grid ? 'grid' : 'none',
        canvas: {
          width: state.canvas.width || 512,
          height: state.canvas.height || 512,
        },
      },
      rig: {
        bones: state.bones.map(function (b) {
          return {
            id: b.id,
            parent: b.parent,
            x: b.x || 0,
            y: b.y || 0,
            rotation: b.rotation || 0,
          }
        }),
        parts: parts,
      },
      params: state.params || defaultParams(state.bones),
      hitareas: state.hitareas || defaultHitareas(parts),
      motions: state.motions || defaultMotions(),
      textures: textures,
    }
  }

  function bundleToState(bundle) {
    var state = defaultState()
    state.name = bundle.manifest.name || state.name
    state.canvas = {
      width: (bundle.manifest.canvas && bundle.manifest.canvas.width) || 512,
      height: (bundle.manifest.canvas && bundle.manifest.canvas.height) || 512,
    }
    state.bones = bundle.rig.bones.map(function (b) {
      return {
        id: b.id,
        parent: b.parent,
        x: b.x || 0,
        y: b.y || 0,
        rotation: b.rotation || 0,
      }
    })
    state.layers = []
    state.parts = []
    var texKeys = Object.keys(bundle.textures || {})
    for (var ti = 0; ti < texKeys.length; ti++) {
      var texKey = texKeys[ti]
      var layerId = texKey.replace(/^textures\//, '').replace(/\.png$/i, '')
      state.layers.push({
        id: layerId,
        name: layerId,
        dataUrl: bundle.textures[texKey],
        width: 128,
        height: 128,
      })
    }
    for (var pi = 0; pi < bundle.rig.parts.length; pi++) {
      var part = bundle.rig.parts[pi]
      var lid = part.texture.replace(/^textures\//, '').replace(/\.png$/i, '')
      var layer = layerById(state, lid)
      if (layer) {
        layer.width = part.width
        layer.height = part.height
      }
      var statePart = {
        id: part.id,
        bone: part.bone,
        layerId: lid,
        width: part.width,
        height: part.height,
        originX: part.originX != null ? part.originX : 0.5,
        originY: part.originY != null ? part.originY : 0.5,
        depth: part.depth != null ? part.depth : pi,
      }
      if (part.cutout && part.cutout.length >= 3) {
        statePart.cutout = normalizeCutout(part.cutout)
      }
      if (part.mesh && part.mesh.cols >= 1 && part.mesh.rows >= 1) {
        statePart.mesh = {
          enabled: true,
          cols: part.mesh.cols | 0,
          rows: part.mesh.rows | 0,
          weights: part.mesh.weights
            ? part.mesh.weights.map(cloneWeightEntry)
            : defaultWeights(part.mesh.cols, part.mesh.rows, part.bone),
        }
      }
      state.parts.push(statePart)
    }
    state.selectedBoneId = state.bones[0] ? state.bones[0].id : 'root'
    state.brushBoneId = state.selectedBoneId
    if (bundle.params) state.params = JSON.parse(JSON.stringify(bundle.params))
    if (bundle.motions) state.motions = JSON.parse(JSON.stringify(bundle.motions))
    if (bundle.hitareas) state.hitareas = JSON.parse(JSON.stringify(bundle.hitareas))
    return state
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader()
      reader.onload = function () {
        resolve(String(reader.result || ''))
      }
      reader.onerror = function () {
        reject(new Error('读取文件失败'))
      }
      reader.readAsDataURL(file)
    })
  }

  function loadImageSize(dataUrl) {
    return new Promise(function (resolve, reject) {
      var img = new Image()
      img.onload = function () {
        resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height })
      }
      img.onerror = function () {
        reject(new Error('无法解码图片'))
      }
      img.src = dataUrl
    })
  }

  function addLayerFromFile(state, file, dataUrl, size) {
    var used = Object.create(null)
    for (var i = 0; i < state.layers.length; i++) used[state.layers[i].id] = true
    for (var j = 0; j < state.bones.length; j++) used[state.bones[j].id] = true
    var id = uniqueId(file.name, used)
    state.layers.push({
      id: id,
      name: file.name,
      dataUrl: dataUrl,
      width: size.width,
      height: size.height,
    })
    state.bones.push({
      id: id,
      parent: 'root',
      x: 0,
      y: 0,
      rotation: 0,
    })
    state.parts.push({
      id: id,
      bone: id,
      layerId: id,
      width: size.width,
      height: size.height,
      originX: 0.5,
      originY: 0.5,
      depth: state.parts.length,
    })
    state.selectedBoneId = id
    state.brushBoneId = id
    return id
  }

  function downloadJson(filename, obj) {
    var text = JSON.stringify(obj, null, 2)
    var blob = new Blob([text], { type: 'application/vnd.sepzap-2d-actor+json' })
    var url = URL.createObjectURL(blob)
    var a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(function () {
      URL.revokeObjectURL(url)
    }, 4000)
  }

  function parseImportJson(text) {
    var data
    try {
      data = JSON.parse(text)
    } catch (e) {
      throw new Error('不是合法的 JSON')
    }
    if (!data || !data.manifest || data.manifest.format !== 'sepzap-2d-actor') {
      throw new Error('需要 sepzap-2d-actor 包')
    }
    return data
  }

  function unzipPngEntries(arrayBuffer) {
    var bytes = new Uint8Array(arrayBuffer)
    var out = []
    var pos = 0
    while (pos + 30 <= bytes.length) {
      if (bytes[pos] !== 0x50 || bytes[pos + 1] !== 0x4b || bytes[pos + 2] !== 0x03 || bytes[pos + 3] !== 0x04) {
        break
      }
      var comp = bytes[pos + 8] | (bytes[pos + 9] << 8)
      if (comp !== 0) {
        throw new Error('ZIP 须为未压缩格式（仅支持 STORE）')
      }
      var compSize =
        bytes[pos + 18] |
        (bytes[pos + 19] << 8) |
        (bytes[pos + 20] << 16) |
        (bytes[pos + 21] << 24)
      var nameLen = bytes[pos + 26] | (bytes[pos + 27] << 8)
      var extraLen = bytes[pos + 28] | (bytes[pos + 29] << 8)
      var nameStart = pos + 30
      var nameEnd = nameStart + nameLen
      if (nameEnd > bytes.length) break
      var name = ''
      for (var ni = nameStart; ni < nameEnd; ni++) name += String.fromCharCode(bytes[ni])
      var dataStart = nameEnd + extraLen
      var dataEnd = dataStart + compSize
      if (dataEnd > bytes.length) break
      if (/\.png$/i.test(name) && name.indexOf('__MACOSX') < 0) {
        out.push({ name: name.split('/').pop() || name, bytes: bytes.subarray(dataStart, dataEnd) })
      }
      pos = dataEnd
    }
    if (!out.length) throw new Error('ZIP 里没有 PNG 图层')
    return out
  }

  function pngBytesToDataUrl(bytes) {
    var bin = ''
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
    return 'data:image/png;base64,' + btoa(bin)
  }

  global.PocketActor2DPack = {
    sanitizeId: sanitizeId,
    defaultState: defaultState,
    stateToBundle: stateToBundle,
    bundleToState: bundleToState,
    boneById: boneById,
    partById: partById,
    layerById: layerById,
    hasGridParts: hasGridParts,
    ensurePartMesh: ensurePartMesh,
    setMeshEnabled: setMeshEnabled,
    setMeshSize: setMeshSize,
    paintMeshWeights: paintMeshWeights,
    uvInsideCutout: uvInsideCutout,
    gridCellTouchesCutout: gridCellTouchesCutout,
    gridVertTouchesCutout: gridVertTouchesCutout,
    weightForBone: weightForBone,
    defaultWeights: defaultWeights,
    readFileAsDataUrl: readFileAsDataUrl,
    loadImageSize: loadImageSize,
    addLayerFromFile: addLayerFromFile,
    downloadJson: downloadJson,
    parseImportJson: parseImportJson,
    unzipPngEntries: unzipPngEntries,
    pngBytesToDataUrl: pngBytesToDataUrl,
    defaultCutout: defaultCutout,
    normalizeCutout: normalizeCutout,
  }
})(typeof globalThis !== 'undefined' ? globalThis : window)
