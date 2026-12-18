;(function () {
  var STORAGE = 'pocket-actor2d-studio-v2'
  var LEGACY_STORAGE = 'pocket-actor2d-studio-v1'
  var WORKS_INDEX_KEY = 'pocket-actor2d-studio.works.v1'
  var Pack = window.PocketActor2DPack
  var errEl = document.getElementById('error')
  var toastEl = document.getElementById('toast')
  var canvas = document.getElementById('stage')
  var nameInput = document.getElementById('name-input')
  var layerList = document.getElementById('layer-list')
  var boneList = document.getElementById('bone-list')
  var boneSliders = document.getElementById('bone-sliders')
  var partSliders = document.getElementById('part-sliders')
  var meshSliders = document.getElementById('mesh-sliders')
  var weightCanvas = document.getElementById('weight-canvas')
  var guideCanvas = document.getElementById('guide-canvas')
  var guideCtx = guideCanvas ? guideCanvas.getContext('2d') : null
  var previewHint = document.getElementById('preview-hint')
  var emptyStage = document.getElementById('empty-stage')
  var motionBlock = document.getElementById('motion-block')
  var motionList = document.getElementById('motion-list')
  var actor = null
  var previewToken = 0
  var previewMotionName = ''
  var lastBundle = null
  var painting = false
  var currentStep = ''
  var cutoutDrag = -1
  var cutoutSel = -1
  var faceEdit = null
  var faceDrag = -1

  var BONE_SPECS = [
    { key: 'x', label: '左右', min: -240, max: 240 },
    { key: 'y', label: '上下', min: -240, max: 240 },
    { key: 'rotation', label: '旋转', min: -180, max: 180 },
  ]
  var PART_SPECS = [
    { key: 'originX', label: '锚点 X', min: 0, max: 1, step: 0.01 },
    { key: 'originY', label: '锚点 Y', min: 0, max: 1, step: 0.01 },
    { key: 'depth', label: '深度', min: -20, max: 40, step: 1 },
  ]

  function fail(msg) {
    if (errEl) {
      errEl.hidden = false
      errEl.textContent = msg
    } else {
      document.body.textContent = msg
    }
  }

  function toast(msg, kind) {
    if (!toastEl) return
    toastEl.hidden = false
    toastEl.textContent = msg
    toastEl.classList.toggle('is-error', kind === 'error')
    clearTimeout(toast._t)
    toast._t = setTimeout(function () {
      toastEl.hidden = true
    }, 2200)
  }

  if (typeof THREE === 'undefined') {
    fail('还缺运行组件')
    return
  }
  if (typeof PocketActor2D === 'undefined') {
    fail('还缺运行组件')
    return
  }
  if (!Pack) {
    fail('还缺运行组件')
    return
  }

  var state = Pack.defaultState()
  var surface = 'library'
  var libraryMenuId = null

  function nextWorkId() {
    return 'w-' + Math.random().toString(36).slice(2, 10)
  }

  function emptyWorksIndex() {
    return { version: 1, activeId: null, items: [] }
  }

  function workDocKey(id) {
    return 'pocket-actor2d-studio.work.' + id
  }

  function readJson(key) {
    try {
      var raw = localStorage.getItem(key)
      return raw ? JSON.parse(raw) : null
    } catch (e) {
      return null
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch (e2) {
      /* private mode */
    }
  }

  function loadWorksIndex() {
    var parsed = readJson(WORKS_INDEX_KEY)
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 || !Array.isArray(parsed.items)) {
      return emptyWorksIndex()
    }
    return {
      version: 1,
      activeId: typeof parsed.activeId === 'string' ? parsed.activeId : null,
      items: parsed.items.filter(function (item) {
        return item && typeof item.id === 'string'
      }),
    }
  }

  function saveWorksIndex(index) {
    writeJson(WORKS_INDEX_KEY, index)
  }

  function normalizeActorState(row) {
    if (!row || !row.bones || !row.layers) return null
    if (!row.brushBoneId) row.brushBoneId = row.selectedBoneId || 'root'
    if (row.brushSize == null) row.brushSize = 0.18
    if (!row.selectedLayerId) {
      var savedPart = null
      var si
      for (si = 0; row.parts && si < row.parts.length; si++) {
        if (row.parts[si].bone === row.selectedBoneId || row.parts[si].layerId === row.selectedBoneId) {
          savedPart = row.parts[si]
          break
        }
      }
      row.selectedLayerId = savedPart ? savedPart.layerId : (row.layers[0] && row.layers[0].id) || ''
    }
    return row
  }

  function readWorkDoc(id) {
    return normalizeActorState(readJson(workDocKey(id)))
  }

  function metaFromState(id, row, thumb) {
    return {
      id: id,
      name: (row && row.name) || '未命名角色',
      updatedAt: Date.now(),
      layers: row && row.layers ? row.layers.length : 0,
      thumb: thumb,
    }
  }

  function upsertWork(id, row, thumb) {
    var index = loadWorksIndex()
    var keep = index.items.filter(function (item) { return item.id === id })[0]
    var meta = metaFromState(id, row, thumb != null ? thumb : (keep && keep.thumb))
    writeJson(workDocKey(id), row)
    index = {
      version: 1,
      activeId: id,
      items: [meta].concat(index.items.filter(function (item) { return item.id !== id })),
    }
    saveWorksIndex(index)
    return index
  }

  function migrateLegacyActor() {
    var existing = loadWorksIndex()
    if (existing.items.length) return existing
    var saved = normalizeActorState(readJson(STORAGE)) || normalizeActorState(readJson(LEGACY_STORAGE))
    if (!saved) return existing
    var id = nextWorkId()
    var index = upsertWork(id, saved)
    try {
      localStorage.removeItem(STORAGE)
      localStorage.removeItem(LEGACY_STORAGE)
    } catch (e3) {
      /* private mode */
    }
    return index
  }

  migrateLegacyActor()

  function saveState() {
    if (surface !== 'work') return
    var id = loadWorksIndex().activeId
    if (!id) return
    upsertWork(id, state)
  }

  function partsForBone(boneId) {
    var out = []
    for (var i = 0; i < state.parts.length; i++) {
      if (state.parts[i].bone === boneId) out.push(state.parts[i])
    }
    return out
  }

  function primaryPart(boneId) {
    var parts = partsForBone(boneId)
    if (parts.length) return parts[0]
    for (var i = 0; i < state.parts.length; i++) {
      if (state.parts[i].layerId === boneId) return state.parts[i]
    }
    return null
  }

  function partForLayer(layerId) {
    if (!layerId) return null
    for (var i = 0; i < state.parts.length; i++) {
      if (state.parts[i].layerId === layerId) return state.parts[i]
    }
    return null
  }

  function selectedPart() {
    return partForLayer(state.selectedLayerId) || primaryPart(state.selectedBoneId)
  }

  function syncLayerToBone(boneId) {
    var cur = partForLayer(state.selectedLayerId)
    if (cur && cur.bone === boneId) return
    var parts = partsForBone(boneId)
    state.selectedLayerId = parts[0] ? parts[0].layerId : state.selectedLayerId || ''
  }

  function selectFromHit(clientX, clientY) {
    if (!actor || typeof actor.hitTest !== 'function') return
    var hit = actor.hitTest(clientX, clientY)
    if (!hit) return
    var part = Pack.partById(state, hit)
    if (part && part.bone) {
      setSelectedBone(part.bone, part.layerId)
      return
    }
    if (Pack.boneById(state, hit)) setSelectedBone(hit)
  }

  function setSelectedBone(id, layerId) {
    state.selectedBoneId = id
    if (layerId) state.selectedLayerId = layerId
    else syncLayerToBone(id)
    saveState()
    renderAll()
    drawGuide()
    applyPreviewMotion()
  }

  function setSelectedLayer(layerId) {
    state.selectedLayerId = layerId
    var part = partForLayer(layerId)
    if (part && part.bone) state.selectedBoneId = part.bone
    saveState()
    renderAll()
    drawGuide()
    applyPreviewMotion()
  }

  function ensureSelection() {
    if (!Pack.boneById(state, state.selectedBoneId) && state.bones[0]) {
      state.selectedBoneId = state.bones[0].id
    }
    if (!partForLayer(state.selectedLayerId)) syncLayerToBone(state.selectedBoneId)
  }

  function hasActor() {
    return !!(state.layers && state.layers.length)
  }

  function syncHasActor() {
    document.body.classList.toggle('has-actor', hasActor())
    var clips = document.getElementById('studio-clips')
    if (clips) clips.hidden = !hasActor()
  }

  function weightPreviewSpec() {
    if (currentStep !== 'mesh') return null
    var part = selectedPart()
    if (!part || !part.mesh || !part.mesh.enabled) return null
    var brush = state.brushBoneId || part.bone
    if (!Pack.boneById(state, brush)) return null
    var poseId = brush
    var prop = 'rotation.z'
    var val = 18
    var bone = Pack.boneById(state, poseId)
    if (!bone.parent) {
      if (part.bone && part.bone !== poseId && Pack.boneById(state, part.bone)) {
        poseId = part.bone
      } else {
        prop = 'x'
        val = 28
      }
    }
    return { id: poseId, prop: prop, val: val }
  }

  function attachWeightPreviewMotion(bundle) {
    var spec = weightPreviewSpec()
    if (!spec || !bundle) return
    if (!bundle.motions) bundle.motions = {}
    bundle.motions.weightPreview = {
      format: 'pocket-2d-motion',
      version: 1,
      duration: 1,
      loop: true,
      tracks: [{ target: 'bone', id: spec.id, prop: spec.prop, keys: [[0, spec.val], [1, spec.val]] }],
    }
  }

  function boneWorld(boneId, posed) {
    var chain = []
    var cur = Pack.boneById(state, boneId)
    while (cur) {
      chain.push(cur)
      cur = cur.parent ? Pack.boneById(state, cur.parent) : null
    }
    chain.reverse()
    var spec = posed === false ? null : weightPreviewSpec()
    var x = 0
    var y = 0
    var rot = 0
    for (var i = 0; i < chain.length; i++) {
      var bone = chain[i]
      var rad = rot
      var lx = bone.x || 0
      var ly = bone.y || 0
      var localRot = ((bone.rotation || 0) * Math.PI) / 180
      if (spec && spec.id === bone.id) {
        if (spec.prop === 'x') lx += spec.val
        if (spec.prop === 'y') ly += spec.val
        if (spec.prop === 'rotation.z') localRot += (spec.val * Math.PI) / 180
      }
      x += lx * Math.cos(rad) - ly * Math.sin(rad)
      y += lx * Math.sin(rad) + ly * Math.cos(rad)
      rot += localRot
    }
    return { x: x, y: y, rot: rot }
  }

  function applyAffine(aff, lx, ly) {
    return {
      x: aff.x + lx * Math.cos(aff.rot) - ly * Math.sin(aff.rot),
      y: aff.y + lx * Math.sin(aff.rot) + ly * Math.cos(aff.rot),
    }
  }

  function invertAffine(aff, wx, wy) {
    return rotateLocal(wx - aff.x, wy - aff.y, -aff.rot)
  }

  function gridBindLocal(part, u, v) {
    var ox = part.originX != null ? part.originX : 0.5
    var oy = part.originY != null ? part.originY : 0.5
    return {
      lx: (u - ox) * (part.width || 0),
      ly: (oy - v) * (part.height || 0),
    }
  }

  function gridVertWorld(part, cx, ry) {
    var mesh = part.mesh
    var cols = mesh.cols | 0
    var rows = mesh.rows | 0
    var u = cols > 0 ? cx / cols : 0
    var v = rows > 0 ? ry / rows : 0
    var bind = gridBindLocal(part, u, v)
    var home = applyAffine(boneWorld(part.bone, false), bind.lx, bind.ly)
    var entry = mesh.weights && mesh.weights[ry * (cols + 1) + cx]
    if (!entry || !entry.length) return home
    var wx = 0
    var wy = 0
    var wsum = 0
    for (var i = 0; i < entry.length; i++) {
      var inf = entry[i]
      var rest = boneWorld(inf.bone, false)
      var local = invertAffine(rest, home.x, home.y)
      var posed = applyAffine(boneWorld(inf.bone, true), local.x, local.y)
      var wt = inf.w || 0
      wx += wt * posed.x
      wy += wt * posed.y
      wsum += wt
    }
    if (wsum <= 0) return home
    return { x: wx / wsum, y: wy / wsum }
  }

  function barycentric(p, a, b, c) {
    var v0x = b.x - a.x
    var v0y = b.y - a.y
    var v1x = c.x - a.x
    var v1y = c.y - a.y
    var v2x = p.x - a.x
    var v2y = p.y - a.y
    var den = v0x * v1y - v1x * v0y
    if (Math.abs(den) < 1e-8) return null
    var vv = (v2x * v1y - v1x * v2y) / den
    var ww = (v0x * v2y - v2x * v0y) / den
    var uu = 1 - vv - ww
    if (uu < -0.02 || vv < -0.02 || ww < -0.02) return null
    return { a: uu, b: vv, c: ww }
  }

  function screenToWorld(sx, sy, cssW, cssH) {
    var view = viewSize(cssW, cssH)
    return {
      x: (sx / cssW) * view.viewW - view.viewW / 2,
      y: view.viewH / 2 - (sy / cssH) * view.viewH,
    }
  }

  function pointerToPartUv(ev, part) {
    if (!part || !part.mesh || !canvas) return null
    var rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    var world = screenToWorld(ev.clientX - rect.left, ev.clientY - rect.top, rect.width, rect.height)
    var mesh = part.mesh
    var cols = mesh.cols | 0
    var rows = mesh.rows | 0
    var ry
    var cx
    for (ry = 0; ry < rows; ry++) {
      for (cx = 0; cx < cols; cx++) {
        if (!Pack.gridCellTouchesCutout(part.cutout, cx, ry, cols, rows)) continue
        var a = gridVertWorld(part, cx, ry)
        var b = gridVertWorld(part, cx + 1, ry)
        var c = gridVertWorld(part, cx + 1, ry + 1)
        var d = gridVertWorld(part, cx, ry + 1)
        var ua = cx / cols
        var va = ry / rows
        var ub = (cx + 1) / cols
        var vb = (ry + 1) / rows
        var hit = barycentric(world, a, d, b)
        if (hit) {
          return {
            nx: hit.a * ua + hit.b * ua + hit.c * ub,
            ny: hit.a * va + hit.b * vb + hit.c * va,
          }
        }
        hit = barycentric(world, b, d, c)
        if (hit) {
          return {
            nx: hit.a * ub + hit.b * ua + hit.c * ub,
            ny: hit.a * va + hit.b * vb + hit.c * vb,
          }
        }
      }
    }
    return null
  }

  function viewSize(cssW, cssH) {
    var designW = (state.canvas && state.canvas.width) || 512
    var designH = (state.canvas && state.canvas.height) || 512
    var aspect = cssW / cssH
    var designAspect = designW / designH
    if (aspect >= designAspect) {
      return { viewW: designH * aspect, viewH: designH }
    }
    return { viewW: designW, viewH: designW / aspect }
  }

  function worldToScreen(wx, wy, cssW, cssH) {
    var view = viewSize(cssW, cssH)
    return {
      x: ((wx + view.viewW / 2) / view.viewW) * cssW,
      y: ((view.viewH / 2 - wy) / view.viewH) * cssH,
    }
  }

  function rotateLocal(lx, ly, rot) {
    return {
      x: lx * Math.cos(rot) - ly * Math.sin(rot),
      y: lx * Math.sin(rot) + ly * Math.cos(rot),
    }
  }

  function cutoutPoints(part) {
    if (part.cutout && part.cutout.length >= 3) return part.cutout
    return Pack.defaultCutout()
  }

  function uvToWorld(part, u, v) {
    var w = part.width || 0
    var h = part.height || 0
    var ox = part.originX != null ? part.originX : 0.5
    var oy = part.originY != null ? part.originY : 0.5
    var pw = boneWorld(part.bone)
    var r = rotateLocal((u - ox) * w, (oy - v) * h, pw.rot)
    return { x: pw.x + r.x, y: pw.y + r.y }
  }

  function partCorners(part) {
    return cutoutPoints(part).map(function (pt) {
      return uvToWorld(part, pt[0], pt[1])
    })
  }

  function pointerToLayerUv(ev, part) {
    if (!part || !canvas) return null
    var rect = canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    var world = screenToWorld(ev.clientX - rect.left, ev.clientY - rect.top, rect.width, rect.height)
    var pw = boneWorld(part.bone)
    var dx = world.x - pw.x
    var dy = world.y - pw.y
    var local = rotateLocal(dx, dy, -pw.rot)
    var ox = part.originX != null ? part.originX : 0.5
    var oy = part.originY != null ? part.originY : 0.5
    return {
      nx: ox + local.x / (part.width || 1),
      ny: oy - local.y / (part.height || 1),
    }
  }

  function ensurePartCutout(part) {
    if (!part.cutout || part.cutout.length < 3) {
      part.cutout = Pack.defaultCutout()
    }
    return part.cutout
  }

  function drawMeshWeights(ctx, part, cssW, cssH, accent) {
    var mesh = part.mesh
    if (!mesh || !mesh.enabled) return
    var cols = mesh.cols | 0
    var rows = mesh.rows | 0
    var brushBone = state.brushBoneId || part.bone
    var cx
    var ry
    ctx.save()
    ctx.strokeStyle = accent
    ctx.globalAlpha = 0.35
    ctx.lineWidth = 1
    for (ry = 0; ry <= rows; ry++) {
      for (cx = 0; cx < cols; cx++) {
        var above = ry > 0 && Pack.gridCellTouchesCutout(part.cutout, cx, ry - 1, cols, rows)
        var below = ry < rows && Pack.gridCellTouchesCutout(part.cutout, cx, ry, cols, rows)
        if (!above && !below) continue
        var a = worldToScreen(gridVertWorld(part, cx, ry).x, gridVertWorld(part, cx, ry).y, cssW, cssH)
        var b = worldToScreen(
          gridVertWorld(part, cx + 1, ry).x,
          gridVertWorld(part, cx + 1, ry).y,
          cssW,
          cssH,
        )
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }
    for (cx = 0; cx <= cols; cx++) {
      for (ry = 0; ry < rows; ry++) {
        var left = cx > 0 && Pack.gridCellTouchesCutout(part.cutout, cx - 1, ry, cols, rows)
        var right = cx < cols && Pack.gridCellTouchesCutout(part.cutout, cx, ry, cols, rows)
        if (!left && !right) continue
        var c = worldToScreen(gridVertWorld(part, cx, ry).x, gridVertWorld(part, cx, ry).y, cssW, cssH)
        var d = worldToScreen(
          gridVertWorld(part, cx, ry + 1).x,
          gridVertWorld(part, cx, ry + 1).y,
          cssW,
          cssH,
        )
        ctx.beginPath()
        ctx.moveTo(c.x, c.y)
        ctx.lineTo(d.x, d.y)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
    for (ry = 0; ry <= rows; ry++) {
      for (cx = 0; cx <= cols; cx++) {
        if (!Pack.uvInsideCutout(part.cutout, cols > 0 ? cx / cols : 0, rows > 0 ? ry / rows : 0)) continue
        var vi = ry * (cols + 1) + cx
        var wt = Pack.weightForBone(mesh.weights && mesh.weights[vi], brushBone)
        var p = worldToScreen(gridVertWorld(part, cx, ry).x, gridVertWorld(part, cx, ry).y, cssW, cssH)
        ctx.fillStyle = accent
        ctx.globalAlpha = 0.18 + wt * 0.82
        ctx.beginPath()
        ctx.arc(p.x, p.y, 4 + wt * 2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }

  function selectionCaption() {
    if (!state.layers.length) return '还没有角色'
    var bone = Pack.boneById(state, state.selectedBoneId)
    var part = selectedPart()
    var layer = part ? Pack.layerById(state, part.layerId) : Pack.layerById(state, state.selectedLayerId)
    if (currentStep === 'import') return previewMotionName || resolvePreviewMotion() || (state.layers.length + ' 层')
    if (currentStep === 'object' && layer) return layer.name || layer.id
    if (bone) return bone.id
    return state.layers.length + ' 层'
  }

  function listStudioMotions() {
    var names = []
    if (actor && typeof actor.listMotions === 'function') {
      names = actor.listMotions()
    } else if (lastBundle && lastBundle.motions) {
      names = Object.keys(lastBundle.motions)
    } else if (state.motions) {
      names = Object.keys(state.motions)
    }
    return names.filter(function (name) {
      return name && name !== 'weightPreview'
    })
  }

  function motionDef(name) {
    if (state.motions && state.motions[name]) return state.motions[name]
    if (lastBundle && lastBundle.motions && lastBundle.motions[name]) return lastBundle.motions[name]
    return null
  }

  function motionLoops(name) {
    var motion = motionDef(name)
    return !!(motion && motion.loop)
  }

  function firstLoopingMotion(names) {
    var list = names || listStudioMotions()
    for (var i = 0; i < list.length; i++) {
      if (motionLoops(list[i])) return list[i]
    }
    return list[0] || ''
  }

  function resolvePreviewMotion() {
    var names = listStudioMotions()
    if (!names.length) return ''
    if (previewMotionName && previewMotionName !== 'weightPreview' && names.indexOf(previewMotionName) >= 0) {
      return previewMotionName
    }
    return firstLoopingMotion(names)
  }

  function isPlayingStep() {
    return currentStep === 'play' || currentStep === 'import' || (currentStep === 'make' && !(faceEdit && faceEdit.active))
  }

  function motionLabel(name) {
    var def =
      (state.motions && state.motions[name]) ||
      (lastBundle && lastBundle.motions && lastBundle.motions[name])
    return (def && def.label) || name
  }

  function clientToLook(clientX, clientY) {
    var rect = canvas.getBoundingClientRect()
    var nx = ((clientX - rect.left) / rect.width - 0.5) * 2
    var ny = -((clientY - rect.top) / rect.height - 0.5) * 2
    return { x: nx * 30, y: ny * 22 }
  }

  function playStudioMotion(name) {
    var names = listStudioMotions()
    if (names.indexOf(name) < 0) return
    previewMotionName = name
    renderMotions()
    if (previewHint && isPlayingStep()) previewHint.textContent = motionLabel(name)
    if (!actor) return
    try {
      if (!motionLoops(name)) {
        actor.playMotion(name, {
          onDone: function () {
            var back = firstLoopingMotion()
            if (back && back !== name) playStudioMotion(back)
            else renderMotions()
          },
        })
      } else {
        actor.playMotion(name)
      }
    } catch (e) {
      toast(e.message || String(e), 'error')
    }
  }

  function renderMotions() {
    if (!motionList) return
    motionList.textContent = ''
    var names = listStudioMotions()
    if (motionBlock) motionBlock.hidden = !state.layers.length || !names.length
    if (!state.layers.length || !names.length) return
    for (var i = 0; i < names.length; i++) {
      ;(function (name) {
        var btn = document.createElement('button')
        btn.type = 'button'
        btn.textContent = motionLabel(name)
        if (previewMotionName === name) btn.classList.add('is-on')
        btn.addEventListener('click', function () {
          playStudioMotion(name)
        })
        motionList.appendChild(btn)
      })(names[i])
    }
  }

  function syncGuideEdit() {
    if (!guideCanvas) return
    guideCanvas.classList.toggle('is-edit', currentStep === 'object' || !!(faceEdit && faceEdit.active))
  }

  function applyPreviewMotion() {
    if (!actor) return
    if (faceEdit && faceEdit.active) {
      actor.stopMotion()
      if (actor.setLookAtEnabled) actor.setLookAtEnabled(false)
      return
    }
    if (isPlayingStep()) {
      if (!state.layers.length) return
      var name = resolvePreviewMotion()
      if (name) playStudioMotion(name)
      return
    }
    if (currentStep === 'mesh' && weightPreviewSpec()) {
      try {
        actor.playMotion('weightPreview')
        return
      } catch (e) {
        /* preview motion missing */
      }
    }
    actor.stopMotion()
  }

  function faceEditPart() {
    if (!faceEdit || !faceEdit.partId) return null
    return Pack.partById(state, faceEdit.partId)
  }

  function drawFaceGizmo(ctx, cssW, cssH, accent, ink) {
    var part = faceEditPart()
    var pts = faceEdit && faceEdit.points
    if (!part || !pts || pts.length < 4) return
    var i
    ctx.save()
    ctx.strokeStyle = accent
    ctx.lineWidth = 2
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    for (i = 0; i < 4; i++) {
      var w = uvToWorld(part, pts[i][0], pts[i][1])
      var s = worldToScreen(w.x, w.y, cssW, cssH)
      if (i === 0) ctx.moveTo(s.x, s.y)
      else ctx.lineTo(s.x, s.y)
    }
    ctx.closePath()
    ctx.stroke()
    ctx.setLineDash([])
    for (i = 0; i < 4; i++) {
      var hw = uvToWorld(part, pts[i][0], pts[i][1])
      var hs = worldToScreen(hw.x, hw.y, cssW, cssH)
      ctx.fillStyle = i === faceDrag ? accent : ink
      ctx.beginPath()
      ctx.arc(hs.x, hs.y, i === faceDrag ? 7 : 6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  function hitFaceHandle(ev, part) {
    if (!faceEdit || !faceEdit.points || !canvas) return -1
    var rect = canvas.getBoundingClientRect()
    var pts = faceEdit.points
    var i
    for (i = 0; i < pts.length; i++) {
      var w = uvToWorld(part, pts[i][0], pts[i][1])
      var s = worldToScreen(w.x, w.y, rect.width, rect.height)
      var dx = ev.clientX - rect.left - s.x
      var dy = ev.clientY - rect.top - s.y
      if (dx * dx + dy * dy <= 18 * 18) return i
    }
    return -1
  }

  function commitFaceKeyform(persist) {
    var Edit = window.PocketActor2DParamEdit
    var Deform = window.PocketActor2DDeformEdit
    if (!faceEdit) return
    var pts = faceEdit.points
    var did = faceEdit.deformerId
    if (!pts || !did) return
    var i
    if (faceEdit.persistDeformer && Deform && Deform.setPoints) {
      Deform.setPoints(state, did, pts)
      if (lastBundle && lastBundle.deformers) {
        for (i = 0; i < lastBundle.deformers.length; i++) {
          if (lastBundle.deformers[i].id === did) {
            lastBundle.deformers[i].points = pts.map(function (p) {
              return [p[0], p[1]]
            })
          }
        }
      }
      if (persist) saveState()
      if (actor && actor.getPose) actor.getPose()
      return
    }
    if (!Edit || !faceEdit.writes) return
    for (i = 0; i < faceEdit.writes.length; i++) {
      var row = faceEdit.writes[i]
      if (!row || !row.id) continue
      var kf = { value: row.value, bones: {}, verts: {}, deformers: {} }
      kf.deformers[did] = { points: pts.map(function (p) { return [p[0], p[1]] }) }
      Edit.setKeyform(state, row.id, kf)
    }
    if (lastBundle && state.params) {
      lastBundle.params = JSON.parse(JSON.stringify(state.params))
    }
    if (persist) saveState()
    if (actor && actor.setParam) {
      for (i = 0; i < faceEdit.writes.length; i++) {
        if (faceEdit.writes[i] && faceEdit.writes[i].id) {
          actor.setParam(faceEdit.writes[i].id, faceEdit.writes[i].value)
        }
      }
    }
  }

  function drawGuide() {
    if (!guideCanvas || !guideCtx) return
    var host = canvas
    var cssW = host.clientWidth || guideCanvas.clientWidth
    var cssH = host.clientHeight || guideCanvas.clientHeight
    if (cssW <= 0 || cssH <= 0) {
      guideCtx.clearRect(0, 0, guideCanvas.width, guideCanvas.height)
      return
    }
    var dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (guideCanvas.width !== Math.round(cssW * dpr) || guideCanvas.height !== Math.round(cssH * dpr)) {
      guideCanvas.width = Math.round(cssW * dpr)
      guideCanvas.height = Math.round(cssH * dpr)
    }
    guideCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    guideCtx.clearRect(0, 0, cssW, cssH)
    if (!state.layers.length) {
      if (previewHint) previewHint.textContent = '还没有角色'
      return
    }
    if (previewHint) previewHint.textContent = selectionCaption()
    if (currentStep === 'import') return

    var rootStyle = getComputedStyle(document.documentElement)
    var accent = (rootStyle.getPropertyValue('--color-accent') || '').trim()
    var muted = (rootStyle.getPropertyValue('--color-muted') || '').trim()
    var ink = (rootStyle.getPropertyValue('--color-ink') || '').trim()
    var selected = state.selectedBoneId
    var i
    for (i = 0; i < state.bones.length; i++) {
      var bone = state.bones[i]
      var world = boneWorld(bone.id)
      var from = bone.parent ? boneWorld(bone.parent) : world
      var a = worldToScreen(from.x, from.y, cssW, cssH)
      var b = worldToScreen(world.x, world.y, cssW, cssH)
      var on = bone.id === selected
      guideCtx.globalAlpha = on ? 1 : 0.55
      guideCtx.strokeStyle = on ? accent : muted
      guideCtx.lineWidth = on ? 2.5 : 1.25
      guideCtx.beginPath()
      guideCtx.moveTo(a.x, a.y)
      guideCtx.lineTo(b.x, b.y)
      guideCtx.stroke()
      guideCtx.fillStyle = on ? accent : muted
      guideCtx.beginPath()
      guideCtx.arc(b.x, b.y, on ? 6 : 3.5, 0, Math.PI * 2)
      guideCtx.fill()
      guideCtx.globalAlpha = 1
    }

    if (currentStep === 'mesh' && state.brushBoneId && state.brushBoneId !== selected) {
      var brushWorld = boneWorld(state.brushBoneId)
      var brushPt = worldToScreen(brushWorld.x, brushWorld.y, cssW, cssH)
      guideCtx.strokeStyle = accent
      guideCtx.lineWidth = 1.5
      guideCtx.beginPath()
      guideCtx.arc(brushPt.x, brushPt.y, 9, 0, Math.PI * 2)
      guideCtx.stroke()
    }

    var part = selectedPart()
    if (part) {
      var pw = boneWorld(part.bone)
      var corners = partCorners(part, pw)
      guideCtx.strokeStyle = accent
      guideCtx.lineWidth = 2
      guideCtx.setLineDash([5, 4])
      guideCtx.beginPath()
      var s0 = worldToScreen(corners[0].x, corners[0].y, cssW, cssH)
      guideCtx.moveTo(s0.x, s0.y)
      for (i = 1; i < corners.length; i++) {
        var sc = worldToScreen(corners[i].x, corners[i].y, cssW, cssH)
        guideCtx.lineTo(sc.x, sc.y)
      }
      guideCtx.closePath()
      guideCtx.stroke()
      guideCtx.setLineDash([])
      if (currentStep === 'object') {
        var pivot = worldToScreen(pw.x, pw.y, cssW, cssH)
        guideCtx.strokeStyle = accent
        guideCtx.lineWidth = 1.5
        guideCtx.beginPath()
        guideCtx.moveTo(pivot.x - 8, pivot.y)
        guideCtx.lineTo(pivot.x + 8, pivot.y)
        guideCtx.moveTo(pivot.x, pivot.y - 8)
        guideCtx.lineTo(pivot.x, pivot.y + 8)
        guideCtx.stroke()
      }
      if (currentStep === 'object') {
        var pts = cutoutPoints(part)
        for (i = 0; i < pts.length; i++) {
          var hp = worldToScreen(uvToWorld(part, pts[i][0], pts[i][1]).x, uvToWorld(part, pts[i][0], pts[i][1]).y, cssW, cssH)
          guideCtx.fillStyle = i === cutoutSel ? accent : ink
          guideCtx.beginPath()
          guideCtx.arc(hp.x, hp.y, i === cutoutSel ? 7 : 5, 0, Math.PI * 2)
          guideCtx.fill()
        }
      }
      if (currentStep === 'mesh' && part.mesh && part.mesh.enabled) {
        drawMeshWeights(guideCtx, part, cssW, cssH, accent)
      }
    }

    if (faceEdit && faceEdit.active) {
      drawFaceGizmo(guideCtx, cssW, cssH, accent, ink)
    }

    var label = Pack.boneById(state, selected)
    if (label) {
      var lp = worldToScreen(boneWorld(label.id).x, boneWorld(label.id).y, cssW, cssH)
      guideCtx.font = '600 12px "PingFang SC", "Noto Sans SC", sans-serif'
      guideCtx.fillStyle = ink
      guideCtx.fillText(label.id, lp.x + 9, lp.y - 8)
    }
  }

  function makeSlider(parent, spec, value, onChange) {
    var row = document.createElement('div')
    row.className = 'slider-row'
    var lab = document.createElement('div')
    lab.className = 'slider-lab'
    var nameEl = document.createElement('span')
    nameEl.textContent = spec.label
    var valEl = document.createElement('span')
    valEl.className = 'slider-val'
    lab.appendChild(nameEl)
    var track = document.createElement('div')
    track.className = 'slider-track'
    track.setAttribute('role', 'slider')
    track.tabIndex = 0
    var fill = document.createElement('div')
    fill.className = 'slider-fill'
    var thumb = document.createElement('button')
    thumb.type = 'button'
    thumb.className = 'slider-thumb'
    track.appendChild(fill)
    track.appendChild(thumb)
    var control = document.createElement('div')
    control.className = 'field-control'
    control.appendChild(track)
    control.appendChild(valEl)
    row.appendChild(lab)
    row.appendChild(control)
    parent.appendChild(row)

    function fmt(v) {
      if (spec.step && spec.step < 1) return v.toFixed(2)
      return String(Math.round(v))
    }

    function setVal(v, silent) {
      var clamped = Math.max(spec.min, Math.min(spec.max, v))
      valEl.textContent = fmt(clamped)
      var pct = (clamped - spec.min) / (spec.max - spec.min || 1)
      fill.style.width = pct * 100 + '%'
      thumb.style.left = pct * 100 + '%'
      track.setAttribute('aria-valuenow', String(clamped))
      if (!silent) onChange(clamped)
    }

    function fromClientX(clientX) {
      var rect = track.getBoundingClientRect()
      var pct = (clientX - rect.left) / rect.width
      pct = Math.max(0, Math.min(1, pct))
      return spec.min + pct * (spec.max - spec.min)
    }

    var dragging = false
    function onMove(ev) {
      if (!dragging) return
      setVal(fromClientX(ev.clientX))
    }
    function onUp() {
      dragging = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    track.addEventListener('pointerdown', function (ev) {
      dragging = true
      track.setPointerCapture(ev.pointerId)
      setVal(fromClientX(ev.clientX))
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    })
    setVal(value, true)
    return { setVal: setVal }
  }

  function bonesInTreeOrder() {
    var byParent = Object.create(null)
    var i
    for (i = 0; i < state.bones.length; i++) {
      var key = state.bones[i].parent || ''
      if (!byParent[key]) byParent[key] = []
      byParent[key].push(state.bones[i])
    }
    var out = []
    var seen = Object.create(null)
    function walk(parentId, depth) {
      var kids = byParent[parentId] || []
      var ki
      for (ki = 0; ki < kids.length; ki++) {
        if (seen[kids[ki].id]) continue
        seen[kids[ki].id] = true
        out.push({ bone: kids[ki], depth: depth })
        walk(kids[ki].id, depth + 1)
      }
    }
    walk('', 0)
    for (i = 0; i < state.bones.length; i++) {
      if (seen[state.bones[i].id]) continue
      seen[state.bones[i].id] = true
      out.push({ bone: state.bones[i], depth: 0 })
      walk(state.bones[i].id, 1)
    }
    return out
  }

  function renderLayers() {
    if (!layerList) return
    layerList.textContent = ''
    if (!state.layers.length) return
    for (var i = 0; i < state.layers.length; i++) {
      ;(function (layer) {
        var part = partForLayer(layer.id)
        var row = document.createElement('div')
        row.className = 'obj-row'
        if (layer.id === state.selectedLayerId) row.classList.add('is-selected')
        else if (part && part.bone === state.selectedBoneId) row.classList.add('is-related')
        var meta = document.createElement('div')
        var title = document.createElement('strong')
        title.textContent = layer.name || layer.id
        var sub = document.createElement('span')
        sub.textContent = part && part.bone ? '绑在 ' + part.bone : '未绑定'
        meta.appendChild(title)
        meta.appendChild(sub)
        row.appendChild(meta)
        row.addEventListener('click', function () {
          setSelectedLayer(layer.id)
        })
        layerList.appendChild(row)
      })(state.layers[i])
    }
  }

  function makeBoneRow(bone) {
    var row = document.createElement('div')
    row.className = 'obj-row'
    if (bone.id === state.selectedBoneId) row.classList.add('is-selected')
    var meta = document.createElement('div')
    var title = document.createElement('strong')
    title.textContent = bone.id
    meta.appendChild(title)
    row.appendChild(meta)
    row.addEventListener('click', function () {
      setSelectedBone(bone.id)
    })
    return row
  }

  function renderBones() {
    if (!boneList) return
    boneList.textContent = ''
    var byParent = Object.create(null)
    var byId = Object.create(null)
    var i
    for (i = 0; i < state.bones.length; i++) {
      byId[state.bones[i].id] = state.bones[i]
      var key = state.bones[i].parent || ''
      if (!byParent[key]) byParent[key] = []
      byParent[key].push(state.bones[i])
    }
    var rows = bonesInTreeOrder()
    for (i = 0; i < rows.length; i++) {
      var bone = rows[i].bone
      var parent = bone.parent ? byId[bone.parent] : null
      if (!parent && (byParent[bone.id] || []).length) continue
      var pair = document.createElement('div')
      pair.className = parent ? 'obj-pair' : 'obj-pair obj-pair-single'
      if (parent) pair.appendChild(makeBoneRow(parent))
      pair.appendChild(makeBoneRow(bone))
      boneList.appendChild(pair)
    }
  }

  function renderBoneEditor() {
    boneSliders.textContent = ''
    var bone = Pack.boneById(state, state.selectedBoneId)
    if (!bone) return

    for (var si = 0; si < BONE_SPECS.length; si++) {
      ;(function (spec) {
        makeSlider(boneSliders, spec, bone[spec.key] || 0, function (v) {
          bone[spec.key] = v
          saveState()
          drawGuide()
          schedulePreview()
        })
      })(BONE_SPECS[si])
    }
  }

  function renderPartEditor() {
    partSliders.textContent = ''
    var part = selectedPart()
    if (!part) {
      var hint = document.createElement('p')
      hint.textContent = '此骨骼还没有绑定部件'
      hint.style.fontSize = '0.82rem'
      hint.style.color = '#5c677a'
      partSliders.appendChild(hint)
      return
    }
    for (var si = 0; si < PART_SPECS.length; si++) {
      ;(function (spec) {
        makeSlider(partSliders, spec, part[spec.key] != null ? part[spec.key] : 0, function (v) {
          part[spec.key] = v
          saveState()
          drawGuide()
          schedulePreview()
        })
      })(PART_SPECS[si])
    }
    var shapeHint = document.createElement('p')
    shapeHint.className = 'mesh-hint'
    shapeHint.textContent = part.cutout && part.cutout.length > 4
      ? '拖点改轮廓。转动时只影响轮廓内的图像。'
      : '拖四个角贴住头部或身体。需要更贴就加点。'
    partSliders.appendChild(shapeHint)
    var shapeActions = document.createElement('div')
    shapeActions.className = 'actions'
    var addPt = document.createElement('button')
    addPt.type = 'button'
    addPt.textContent = '加一点'
    addPt.addEventListener('click', function () {
      var pts = ensurePartCutout(part)
      if (pts.length >= 24) {
        toast('最多 24 个点')
        return
      }
      var a = cutoutSel >= 0 ? cutoutSel : pts.length - 1
      var b = (a + 1) % pts.length
      pts.splice(b, 0, [(pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2])
      cutoutSel = b
      saveState()
      drawGuide()
      schedulePreview()
    })
    shapeActions.appendChild(addPt)
    if (part.cutout && part.cutout.length > 3) {
      var delPt = document.createElement('button')
      delPt.type = 'button'
      delPt.textContent = '删一点'
      delPt.addEventListener('click', function () {
        if (!part.cutout || part.cutout.length <= 3) return
        var idx = cutoutSel >= 0 ? cutoutSel : part.cutout.length - 1
        part.cutout.splice(idx, 1)
        cutoutSel = Math.max(0, idx - 1)
        saveState()
        drawGuide()
        schedulePreview()
      })
      shapeActions.appendChild(delPt)
    }
    if (part.cutout && part.cutout.length >= 3) {
      var reset = document.createElement('button')
      reset.type = 'button'
      reset.textContent = '恢复矩形'
      reset.addEventListener('click', function () {
        delete part.cutout
        cutoutSel = -1
        saveState()
        renderPartEditor()
        drawGuide()
        schedulePreview()
      })
      shapeActions.appendChild(reset)
    }
    partSliders.appendChild(shapeActions)
  }

  function syncWeightOverlay() {
    if (!weightCanvas) return
    var part = selectedPart()
    var show = currentStep === 'mesh' && part && part.mesh && part.mesh.enabled
    weightCanvas.hidden = !show
    if (show) renderWeightCanvas()
  }

  function renderMeshEditor() {
    if (!meshSliders) return
    meshSliders.textContent = ''

    var part = selectedPart()
    if (!part) {
      var empty = document.createElement('p')
      empty.className = 'mesh-hint'
      empty.textContent = '先在对象层点带脸的那一层，再回到网格。'
      meshSliders.appendChild(empty)
      syncWeightOverlay()
      return
    }

    var mesh = Pack.ensurePartMesh(part)

    var toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'mesh-toggle'
    toggle.textContent = mesh.enabled ? '已启用局部变形' : '启用局部变形'
    if (mesh.enabled) toggle.classList.add('is-on')
    toggle.addEventListener('click', function () {
      Pack.setMeshEnabled(part, !mesh.enabled)
      saveState()
      renderAll()
      schedulePreview()
    })
    meshSliders.appendChild(toggle)

    if (!mesh.enabled) {
      syncWeightOverlay()
      return
    }

    makeSlider(meshSliders, { key: 'cols', label: '列数', min: 1, max: 32, step: 1 }, mesh.cols, function (v) {
      Pack.setMeshSize(part, v, part.mesh.rows)
      saveState()
      renderWeightCanvas()
      schedulePreview()
    })
    makeSlider(meshSliders, { key: 'rows', label: '行数', min: 1, max: 32, step: 1 }, mesh.rows, function (v) {
      Pack.setMeshSize(part, part.mesh.cols, v)
      saveState()
      renderWeightCanvas()
      schedulePreview()
    })

    var brushLab = document.createElement('div')
    brushLab.className = 'field-label'
    brushLab.textContent = '刷哪根骨骼'
    meshSliders.appendChild(brushLab)
    var bonePick = document.createElement('div')
    bonePick.className = 'bone-pick'
    for (var bi = 0; bi < state.bones.length; bi++) {
      ;(function (bone) {
        var btn = document.createElement('button')
        btn.type = 'button'
        btn.textContent = bone.id
        if (state.brushBoneId === bone.id) btn.classList.add('is-on')
        btn.addEventListener('click', function () {
          state.brushBoneId = bone.id
          saveState()
          renderWeightCanvas()
          drawGuide()
          schedulePreview()
          for (var pi = 0; pi < bonePick.children.length; pi++) {
            bonePick.children[pi].classList.toggle('is-on', bonePick.children[pi].textContent === bone.id)
          }
        })
        bonePick.appendChild(btn)
      })(state.bones[bi])
    }
    meshSliders.appendChild(bonePick)

    makeSlider(
      meshSliders,
      { key: 'brushSize', label: '笔刷大小', min: 0.04, max: 0.45, step: 0.01 },
      state.brushSize != null ? state.brushSize : 0.18,
      function (v) {
        state.brushSize = v
        saveState()
      },
    )

    syncWeightOverlay()
  }

  function renderWeightCanvas() {
    drawGuide()
  }

  function paintAtPointer(ev) {
    var part = selectedPart()
    if (!part || !part.mesh || !part.mesh.enabled) return
    var p = pointerToPartUv(ev, part)
    if (!p) return
    Pack.paintMeshWeights(
      part,
      state.brushBoneId || part.bone,
      p.nx,
      p.ny,
      state.brushSize != null ? state.brushSize : 0.18,
      1,
    )
    saveState()
    drawGuide()
    schedulePreview()
  }

  function syncEmptyStage() {
    if (!emptyStage) return
    emptyStage.hidden = state.layers.length > 0
  }

  function syncTitle() {
    var title = document.getElementById('title-label')
    if (title) title.textContent = (state.name || '').trim() || '2D 角色工坊'
  }

  var TIP_KEY = 'pocket-actor2d-studio-tip'
  var TIPS = [
    { id: 'starter', text: '点「载入样板：动漫少女呼吸」', sel: '#btn-starter-anime', done: function () { return !!(state.layers && state.layers.length) } },
    { id: 'face-layer', text: '点带脸的那一层', sel: '#layer-list .obj-row', done: function () { return !!selectedPart() } },
    { id: 'mesh', text: '到「网格」做局部变形', sel: '#tab-mesh', done: function () { return currentStep === 'mesh' } },
    { id: 'mesh-on', text: '点「启用局部变形」', sel: '.mesh-toggle', go: 'mesh', done: function () { var p = selectedPart(); return !!(p && p.mesh && p.mesh.enabled) } },
    { id: 'mesh-brush', text: '点 head，再在预览上抹额头', sel: '#mesh-sliders .bone-pick button', go: 'mesh', done: function () { return currentStep === 'make' || currentStep === 'play' } },
    { id: 'make', text: '到「制作」加上视线跟随', sel: '#tab-make', done: function () { return currentStep === 'make' || currentStep === 'play' } },
    { id: 'look', text: '点视线跟随的「加上」', sel: '#btn-face-look', go: 'make', done: function () {
      var params = state.params || {}
      var id
      for (id in params) {
        var def = params[id]
        if (!def || def.role !== 'lookX') continue
        var kfs = def.keyforms || []
        var i
        for (i = 0; i < kfs.length; i++) {
          if (kfs[i] && kfs[i].deformers) return true
        }
      }
      return false
    } },
    { id: 'play', text: '到「播放」拖预览、点角色', sel: '#tab-play', done: function () { return currentStep === 'play' } },
    { id: 'export', text: '改好角色名，点「导出」', sel: '#btn-export', done: function () { return false } },
  ]
  var tipIndex = -1
  var tipEl = document.getElementById('tip')
  var tipBubble = document.getElementById('tip-bubble')
  var tipText = document.getElementById('tip-text')
  var tipTarget = null

  function tipDone() {
    try {
      return localStorage.getItem(TIP_KEY) === 'done'
    } catch (e) {
      return false
    }
  }
  function markTipDone() {
    try {
      localStorage.setItem(TIP_KEY, 'done')
    } catch (e2) {}
    tipIndex = -1
    hideTip()
  }
  function clearTipTarget() {
    if (tipTarget) tipTarget.classList.remove('tip-target')
    tipTarget = null
  }
  function hideTip() {
    clearTipTarget()
    if (tipEl) tipEl.hidden = true
  }
  function placeTip(el) {
    if (!tipBubble) return
    var rect = el.getBoundingClientRect()
    tipBubble.style.visibility = 'hidden'
    if (tipEl) tipEl.hidden = false
    var bw = tipBubble.offsetWidth || 220
    var bh = tipBubble.offsetHeight || 72
    var above = rect.top > bh + 12
    var left = Math.min(Math.max(8, rect.left + rect.width / 2 - bw / 2), window.innerWidth - bw - 8)
    var top = above ? rect.top - bh - 10 : rect.bottom + 10
    if (top < 8) top = 8
    if (top + bh > window.innerHeight - 8) top = Math.max(8, window.innerHeight - bh - 8)
    tipBubble.style.left = left + 'px'
    tipBubble.style.top = top + 'px'
    tipBubble.dataset.edge = above ? 'bottom' : 'top'
    var caret = rect.left + rect.width / 2 - left
    tipBubble.style.setProperty('--tip-caret', Math.min(Math.max(12, caret), bw - 12) + 'px')
    tipBubble.style.visibility = ''
  }
  function showTip() {
    clearTipTarget()
    if (tipIndex < 0 || tipIndex >= TIPS.length || !tipEl || !tipText) {
      hideTip()
      return
    }
    var step = TIPS[tipIndex]
    var el = document.querySelector(step.sel)
    tipText.textContent = step.text
    var nextBtn = document.getElementById('tip-next')
    if (nextBtn) nextBtn.textContent = tipIndex >= TIPS.length - 1 ? '完成' : '下一步'
    if (el && el.getClientRects().length) {
      tipTarget = el
      el.classList.add('tip-target')
      placeTip(el)
    } else if (tipBubble) {
      if (tipEl) tipEl.hidden = false
      tipBubble.style.left = '8px'
      tipBubble.style.top = Math.max(8, window.innerHeight - 120) + 'px'
      tipBubble.dataset.edge = 'top'
    }
  }
  function advanceDoneTips() {
    while (tipIndex >= 0 && tipIndex < TIPS.length && TIPS[tipIndex].done()) tipIndex += 1
    if (tipIndex >= TIPS.length) markTipDone()
  }
  function layoutTip() {
    if (tipDone() || tipIndex < 0) {
      hideTip()
      return
    }
    advanceDoneTips()
    if (tipIndex >= 0) showTip()
  }
  function startTip() {
    try {
      localStorage.removeItem(TIP_KEY)
    } catch (e3) {}
    tipIndex = 0
    showTip()
  }

  function stepDepth(step) {
    if (step === 'import' || step === 'make') return 'full'
    return 'half'
  }

  function setStep(step, fromTip) {
    if (!hasActor() && step !== 'import') step = 'import'
    currentStep = step || 'import'
    document.body.setAttribute('data-depth', hasActor() ? stepDepth(currentStep) : 'full')
    syncHasActor()
    var meta = document.getElementById('objbar-meta')
    if (meta) meta.textContent = hasActor() ? (state.name || '角色') : '还没有角色'
    var tabs = document.querySelectorAll('.steps [data-step]')
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-step') === currentStep
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false')
    }
    var panels = document.querySelectorAll('.panel[data-step]')
    for (var p = 0; p < panels.length; p++) {
      var show = panels[p].getAttribute('data-step') === currentStep
      panels[p].hidden = !show
      panels[p].classList.toggle('is-on', show)
    }
    syncWeightOverlay()
    syncGuideEdit()
    if (actor) actor.resize()
    applyPreviewMotion()
    if (currentStep === 'make') {
      var makeApi = window.PocketActor2DStudio
      if (makeApi && makeApi.renderMake) makeApi.renderMake()
    }
    drawGuide()
    if (!fromTip) layoutTip()
  }

  function renderAll() {
    if (nameInput) nameInput.value = state.name || ''
    syncTitle()
    syncEmptyStage()
    syncHasActor()
    renderLayers()
    renderBones()
    renderBoneEditor()
    renderPartEditor()
    renderMeshEditor()
    renderMotions()
    drawGuide()
    layoutTip()
  }

  var previewTimer = 0
  function schedulePreview() {
    clearTimeout(previewTimer)
    previewTimer = setTimeout(refreshPreview, 180)
  }

  function destroyActor() {
    if (actor) {
      actor.destroy()
      actor = null
    }
  }

  function refreshPreview() {
    var token = ++previewToken
    destroyActor()
    syncEmptyStage()
    if (!state.layers.length) {
      if (previewHint) previewHint.textContent = '还没有角色'
      return
    }
    var bundle
    try {
      bundle = Pack.stateToBundle(state)
      lastBundle = bundle
      attachWeightPreviewMotion(bundle)
    } catch (e) {
      toast(e.message || String(e), 'error')
      return
    }
    try {
      actor = PocketActor2D.create({ canvas: canvas, model: bundle })
    } catch (e) {
      toast(e.message || String(e), 'error')
      return
    }
    actor.ready
      .then(function () {
        if (token !== previewToken) return
        applyPreviewMotion()
        if (faceEdit && faceEdit.active && actor.setLookAtEnabled) actor.setLookAtEnabled(false)
        if (faceEdit && faceEdit.writes && actor.setParam) {
          faceEdit.writes.forEach(function (row) {
            if (row && row.id) actor.setParam(row.id, row.value)
          })
        }
        renderMotions()
        drawGuide()
        if (previewHint) previewHint.textContent = selectionCaption()
      })
      .catch(function (e) {
        if (token !== previewToken) return
        toast(e.message || String(e), 'error')
      })
  }

  function importPngFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || [])
    if (!files.length) return
    var chain = Promise.resolve()
    files.forEach(function (file) {
      if (!/\.png$/i.test(file.name)) return
      chain = chain.then(function () {
        return Pack.readFileAsDataUrl(file).then(function (dataUrl) {
          return Pack.loadImageSize(dataUrl).then(function (size) {
            Pack.addLayerFromFile(state, file, dataUrl, size)
          })
        })
      })
    })
    chain
      .then(function () {
        saveState()
        renderAll()
        setStep('object')
        refreshPreview()
        toast('已导入 ' + files.length + ' 张 PNG')
      })
      .catch(function (e) {
        toast(e.message || String(e), 'error')
      })
  }

  function importZip(file) {
    file
      .arrayBuffer()
      .then(function (buf) {
        var entries = Pack.unzipPngEntries(buf)
        var chain = Promise.resolve()
        entries.forEach(function (entry) {
          chain = chain.then(function () {
            var dataUrl = Pack.pngBytesToDataUrl(entry.bytes)
            return Pack.loadImageSize(dataUrl).then(function (size) {
              Pack.addLayerFromFile(
                state,
                { name: entry.name },
                dataUrl,
                size,
              )
            })
          })
        })
        return chain
      })
      .then(function () {
        saveState()
        renderAll()
        setStep('object')
        refreshPreview()
        toast('已从 ZIP 导入图层')
      })
      .catch(function (e) {
        toast(e.message || String(e), 'error')
      })
  }

  function importP2a(file) {
    file
      .text()
      .then(function (text) {
        var bundle = Pack.parseImportJson(text)
        state = Pack.bundleToState(bundle)
        ensureSelection()
        saveState()
        renderAll()
        setStep('play')
        refreshPreview()
        toast('已打开 ' + (state.name || '角色包'))
      })
      .catch(function (e) {
        toast(e.message || String(e), 'error')
      })
  }

  function namedBundle() {
    var named = nameInput ? nameInput.value.trim() : ''
    state.name = named || state.name || '未命名角色'
    if (nameInput) nameInput.value = state.name
    syncTitle()
    return Pack.stateToBundle(state)
  }

  function exportP2a() {
    if (!state.layers.length) {
      toast('还没有可导出的图层', 'error')
      return
    }
    var bundle = namedBundle()
    var safe = Pack.sanitizeId(state.name || 'actor')
    Pack.downloadJson(safe + '.p2a.json', bundle)
    saveState()
    toast('已导出 ' + safe + '.p2a.json')
  }

  function shareP2a() {
    if (!state.layers.length) {
      toast('还没有可导出的图层', 'error')
      return
    }
    var bundle = namedBundle()
    var safe = Pack.sanitizeId(state.name || 'actor')
    var file = new File([JSON.stringify(bundle)], safe + '.p2a.json', { type: 'application/json' })
    var nav = navigator
    if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
      nav.share({ files: [file], title: state.name || '2D 角色' }).catch(function (e) {
        toast(e.message || String(e), 'error')
      })
      return
    }
    Pack.downloadJson(file.name, bundle)
    toast('已保存')
  }

  function saveLocal() {
    if (nameInput) state.name = nameInput.value.trim() || state.name
    syncTitle()
    saveState()
    toast('已保存')
  }

  function addBone() {
    var used = Object.create(null)
    for (var i = 0; i < state.bones.length; i++) used[state.bones[i].id] = true
    var id = 'bone' + (state.nextId || 1)
    while (used[id]) {
      state.nextId = (state.nextId || 1) + 1
      id = 'bone' + state.nextId
    }
    state.nextId = (state.nextId || 1) + 1
    state.bones.push({ id: id, parent: 'root', x: 0, y: 0, rotation: 0 })
    setSelectedBone(id)
  }

  if (nameInput) {
    nameInput.addEventListener('input', function () {
      state.name = nameInput.value
      syncTitle()
      saveState()
    })
  }

  function loadAnimeBreathStarter() {
    if (!window.PocketActor2DAnimeBreath) {
      toast('内置样板未加载', 'error')
      return
    }
    state = Pack.bundleToState(window.PocketActor2DAnimeBreath.getBundle())
    ensureSelection()
    if (nameInput) nameInput.value = state.name || ''
    saveState()
    renderAll()
    setStep('play')
    refreshPreview()
    toast('已载入样板')
  }

  var helpSheet = document.getElementById('help-sheet')
  var moreBtn = document.getElementById('btn-more')
  var morePop = document.getElementById('more-pop')
  function setMoreOpen(open) {
    if (!morePop || !moreBtn) return
    morePop.hidden = !open
    moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
  }
  function closeMore() {
    setMoreOpen(false)
  }
  function setHelpOpen(open) {
    if (!helpSheet) return
    if (open) closeMore()
    helpSheet.hidden = !open
    if (open) {
      var closeBtn = document.getElementById('btn-help-close')
      if (closeBtn) closeBtn.focus()
    }
  }
  function bindHelp(id) {
    var el = document.getElementById(id)
    if (el) el.addEventListener('click', function () { setHelpOpen(true) })
  }
  bindHelp('btn-help')
  bindHelp('btn-help-empty')
  var helpClose = document.getElementById('btn-help-close')
  if (helpClose) helpClose.addEventListener('click', function () { setHelpOpen(false) })
  var helpScrim = document.getElementById('btn-help-scrim')
  if (helpScrim) helpScrim.addEventListener('click', function () { setHelpOpen(false) })
  window.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return
    if (helpSheet && !helpSheet.hidden) {
      setHelpOpen(false)
      return
    }
    if (morePop && !morePop.hidden) closeMore()
  })

  var starterEmpty = document.getElementById('btn-starter-empty')
  if (starterEmpty) starterEmpty.addEventListener('click', loadAnimeBreathStarter)
  document.getElementById('btn-starter-anime').addEventListener('click', loadAnimeBreathStarter)
  var stepNav = document.querySelector('.steps')
  if (stepNav) {
    stepNav.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-step]')
      if (!btn) return
      setStep(btn.getAttribute('data-step'))
    })
  }
  var actScroll = document.querySelector('.actbar-scroll')
  var actBack = document.getElementById('btn-act-back')
  if (actScroll && actBack) {
    function syncActBack() {
      actBack.hidden = actScroll.scrollLeft <= 8
    }
    actScroll.addEventListener('scroll', syncActBack, { passive: true })
    actBack.addEventListener('click', function () {
      actScroll.scrollTo({ left: 0, behavior: 'smooth' })
    })
    syncActBack()
  }
  document.getElementById('btn-import-png').addEventListener('click', function () {
    document.getElementById('file-png').click()
  })
  document.getElementById('btn-import-zip').addEventListener('click', function () {
    document.getElementById('file-zip').click()
  })
  document.getElementById('btn-import-p2a').addEventListener('click', function () {
    document.getElementById('file-p2a').click()
  })
  document.getElementById('file-png').addEventListener('change', function (ev) {
    importPngFiles(ev.target.files)
    ev.target.value = ''
  })
  document.getElementById('file-zip').addEventListener('change', function (ev) {
    if (ev.target.files && ev.target.files[0]) importZip(ev.target.files[0])
    ev.target.value = ''
  })
  document.getElementById('file-p2a').addEventListener('change', function (ev) {
    if (ev.target.files && ev.target.files[0]) importP2a(ev.target.files[0])
    ev.target.value = ''
  })
  document.getElementById('btn-export').addEventListener('click', function () {
    closeMore()
    exportP2a()
  })
  document.getElementById('btn-add-bone').addEventListener('click', addBone)
  document.getElementById('btn-preview').addEventListener('click', function () {
    closeMore()
    refreshPreview()
  })
  if (moreBtn && morePop) {
    moreBtn.addEventListener('click', function (ev) {
      ev.stopPropagation()
      setMoreOpen(morePop.hidden)
    })
    document.addEventListener('click', function (ev) {
      if (morePop.hidden) return
      var t = ev.target
      if (moreBtn.contains(t) || morePop.contains(t)) return
      closeMore()
    })
  }
  var shareBtn = document.getElementById('btn-share')
  if (shareBtn) {
    var nav = navigator
    var shareOk = !!nav.share
    if (shareOk && nav.canShare) {
      try {
        var probe = new File(['{}'], 'probe.p2a.json', { type: 'application/json' })
        shareOk = !!nav.canShare({ files: [probe] })
      } catch (e) {
        shareOk = false
      }
    }
    shareBtn.hidden = !shareOk
    shareBtn.addEventListener('click', function () {
      closeMore()
      shareP2a()
    })
  }
  var saveBtn = document.getElementById('btn-save')
  if (saveBtn) {
    saveBtn.hidden = true
    saveBtn.addEventListener('click', function () {
      closeMore()
      saveLocal()
    })
  }
  var tipSkip = document.getElementById('tip-skip')
  if (tipSkip) tipSkip.addEventListener('click', markTipDone)
  var tipNext = document.getElementById('tip-next')
  if (tipNext) {
    tipNext.addEventListener('click', function () {
      tipIndex += 1
      if (tipIndex >= TIPS.length) {
        markTipDone()
        return
      }
      var step = TIPS[tipIndex]
      if (step.go && currentStep !== step.go) setStep(step.go, true)
      showTip()
    })
  }
  var tipReplay = document.getElementById('btn-tip-replay')
  if (tipReplay) {
    tipReplay.addEventListener('click', function () {
      closeMore()
      startTip()
    })
  }

  var viewZoom = 1
  var ZOOM_MIN = 1
  var ZOOM_MAX = 2.8
  var ZOOM_STEP = 0.25
  var stageZoom = document.getElementById('stage-zoom')
  var pinch = null
  var pinchLock = false
  var pinchPts = Object.create(null)
  function setViewZoom(next) {
    viewZoom = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next)) * 100) / 100
    if (stageZoom) stageZoom.style.transform = 'scale(' + viewZoom + ')'
    var outBtn = document.getElementById('btn-zoom-out')
    var inBtn = document.getElementById('btn-zoom-in')
    if (outBtn) outBtn.disabled = viewZoom <= ZOOM_MIN
    if (inBtn) inBtn.disabled = viewZoom >= ZOOM_MAX
  }
  function pinchCount() {
    return Object.keys(pinchPts).length
  }
  function pinchDist() {
    var ids = Object.keys(pinchPts)
    if (ids.length < 2) return 0
    var a = pinchPts[ids[0]]
    var b = pinchPts[ids[1]]
    var dx = a.x - b.x
    var dy = a.y - b.y
    return Math.sqrt(dx * dx + dy * dy)
  }
  var zoomOutBtn = document.getElementById('btn-zoom-out')
  var zoomInBtn = document.getElementById('btn-zoom-in')
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', function () { setViewZoom(viewZoom - ZOOM_STEP) })
  if (zoomInBtn) zoomInBtn.addEventListener('click', function () { setViewZoom(viewZoom + ZOOM_STEP) })
  setViewZoom(1)

  var stageEl = document.querySelector('.stage')
  if (stageEl) {
    stageEl.addEventListener('pointerdown', function (ev) {
      if (ev.target.closest && ev.target.closest('.objbar-tools')) return
      pinchPts[ev.pointerId] = { x: ev.clientX, y: ev.clientY }
      if (pinchCount() === 2) {
        pinch = { dist: pinchDist(), zoom: viewZoom }
        pinchLock = true
      }
    }, true)
    stageEl.addEventListener('pointermove', function (ev) {
      if (pinchPts[ev.pointerId]) pinchPts[ev.pointerId] = { x: ev.clientX, y: ev.clientY }
      if (pinch && pinchCount() >= 2) {
        var dist = pinchDist()
        if (pinch.dist > 8) setViewZoom(pinch.zoom * (dist / pinch.dist))
        return
      }
      if (pinchLock) return
      if (!actor || currentStep !== 'play') return
      if (ev.target.closest && ev.target.closest('#empty-stage')) return
      var look = clientToLook(ev.clientX, ev.clientY)
      if (actor.lookAt) actor.lookAt(look.x, look.y)
    })
    function endPinch(ev) {
      delete pinchPts[ev.pointerId]
      if (pinchCount() < 2) pinch = null
      if (pinchCount() === 0) {
        var locked = pinchLock
        pinchLock = false
        return locked
      }
      return pinchLock
    }
    stageEl.addEventListener('pointercancel', function (ev) { endPinch(ev) })
    stageEl.addEventListener('pointerup', function (ev) {
      if (endPinch(ev)) return
      if (!actor) return
      if (ev.target.closest && ev.target.closest('#weight-canvas')) return
      if (ev.target.closest && ev.target.closest('#guide-canvas')) return
      if (ev.target.closest && ev.target.closest('#empty-stage')) return
      if (ev.target.closest && ev.target.closest('.objbar-tools')) return
      if (currentStep === 'play' || currentStep === 'import') {
        var tapName = actor.tapMotionName && actor.tapMotionName()
        if (currentStep === 'play' && tapName) {
          actor.playMotion(tapName, {
            onDone: function () {
              var back = firstLoopingMotion()
              if (back) playStudioMotion(back)
            },
          })
          return
        }
        var names = listStudioMotions()
        if (!names.length) return
        var idx = names.indexOf(previewMotionName)
        playStudioMotion(names[(idx + 1) % names.length])
        return
      }
      selectFromHit(ev.clientX, ev.clientY)
    })
  }

  function hitCutoutHandle(ev, part) {
    if (!canvas) return -1
    var rect = canvas.getBoundingClientRect()
    var pts = cutoutPoints(part)
    var i
    for (i = 0; i < pts.length; i++) {
      var w = uvToWorld(part, pts[i][0], pts[i][1])
      var s = worldToScreen(w.x, w.y, rect.width, rect.height)
      var dx = ev.clientX - rect.left - s.x
      var dy = ev.clientY - rect.top - s.y
      if (dx * dx + dy * dy <= 18 * 18) return i
    }
    return -1
  }

  if (guideCanvas) {
    guideCanvas.addEventListener('pointerdown', function (ev) {
      if (faceEdit && faceEdit.active) {
        var facePart = faceEditPart()
        if (facePart) {
          var faceIdx = hitFaceHandle(ev, facePart)
          if (faceIdx >= 0) {
            ev.preventDefault()
            ev.stopPropagation()
            faceDrag = faceIdx
            guideCanvas.setPointerCapture(ev.pointerId)
            drawGuide()
            return
          }
        }
      }
      if (currentStep !== 'object') return
      var part = selectedPart()
      if (!part) return
      var idx = hitCutoutHandle(ev, part)
      if (idx < 0) return
      ev.preventDefault()
      ev.stopPropagation()
      cutoutDrag = idx
      cutoutSel = idx
      ensurePartCutout(part)
      guideCanvas.setPointerCapture(ev.pointerId)
      drawGuide()
    })
    guideCanvas.addEventListener('pointermove', function (ev) {
      if (faceDrag >= 0 && faceEdit && faceEdit.points) {
        var facePartMove = faceEditPart()
        if (!facePartMove) return
        var faceUv = pointerToLayerUv(ev, facePartMove)
        if (!faceUv) return
        faceEdit.points[faceDrag] = [faceUv.nx, faceUv.ny]
        commitFaceKeyform(false)
        drawGuide()
        return
      }
      if (cutoutDrag < 0 || currentStep !== 'object') return
      var part = selectedPart()
      if (!part) return
      var uv = pointerToLayerUv(ev, part)
      if (!uv) return
      var pts = ensurePartCutout(part)
      pts[cutoutDrag] = [
        Math.max(0, Math.min(1, uv.nx)),
        Math.max(0, Math.min(1, uv.ny)),
      ]
      drawGuide()
    })
    guideCanvas.addEventListener('pointerup', function () {
      if (faceDrag >= 0) {
        faceDrag = -1
        commitFaceKeyform(true)
        drawGuide()
        return
      }
      if (cutoutDrag < 0) return
      cutoutDrag = -1
      saveState()
      renderPartEditor()
      schedulePreview()
    })
    guideCanvas.addEventListener('pointercancel', function () {
      faceDrag = -1
      cutoutDrag = -1
    })
  }

  if (weightCanvas) {
    weightCanvas.addEventListener('pointerdown', function (ev) {
      if (pinchCount() >= 2 || pinchLock) return
      var part = selectedPart()
      if (!part || !part.mesh || !part.mesh.enabled) return
      painting = true
      weightCanvas.setPointerCapture(ev.pointerId)
      paintAtPointer(ev)
    })
    weightCanvas.addEventListener('pointermove', function (ev) {
      if (pinchLock || pinchCount() >= 2) {
        painting = false
        return
      }
      if (!painting) return
      paintAtPointer(ev)
    })
    weightCanvas.addEventListener('pointerup', function () {
      painting = false
      clearTimeout(previewTimer)
      refreshPreview()
    })
    weightCanvas.addEventListener('pointercancel', function () {
      painting = false
    })
  }

  function formatWhen(ts) {
    return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  function captureThumb() {
    try {
      if (!canvas || !state.layers || !state.layers.length) return ''
      return canvas.toDataURL('image/jpeg', 0.72)
    } catch (e) {
      return ''
    }
  }

  function applyWorkState(next) {
    state = normalizeActorState(next) || Pack.defaultState()
    ensureSelection()
    renderAll()
    setStep(hasActor() ? 'play' : 'import')
    refreshPreview()
  }

  function showWork() {
    surface = 'work'
    document.body.setAttribute('data-surface', 'work')
    var lib = document.getElementById('library')
    if (lib) lib.hidden = true
    if (!tipDone()) {
      tipIndex = 0
      layoutTip()
    }
  }

  function showLibrary() {
    var id = loadWorksIndex().activeId
    if (surface === 'work' && id) upsertWork(id, state, captureThumb())
    surface = 'library'
    document.body.setAttribute('data-surface', 'library')
    var lib = document.getElementById('library')
    if (lib) lib.hidden = false
    destroyActor()
    hideTip()
    renderLibrary()
  }

  function openWork(id) {
    var doc = readWorkDoc(id)
    if (!doc) return
    var cur = loadWorksIndex()
    saveWorksIndex({ version: 1, activeId: id, items: cur.items })
    applyWorkState(doc)
    showWork()
  }

  function makeNewWork() {
    var next = Pack.defaultState()
    var id = nextWorkId()
    upsertWork(id, next)
    applyWorkState(next)
    showWork()
  }

  function duplicateOpen(id) {
    var doc = readWorkDoc(id)
    if (!doc) return
    var copy = JSON.parse(JSON.stringify(doc))
    copy.name = ((copy.name || '未命名角色') + ' 副本')
    var nextId = nextWorkId()
    upsertWork(nextId, copy)
    libraryMenuId = null
    applyWorkState(copy)
    showWork()
  }

  function deleteListed(id) {
    try {
      localStorage.removeItem(workDocKey(id))
    } catch (e) {
      /* private mode */
    }
    var index = loadWorksIndex()
    var items = index.items.filter(function (item) { return item.id !== id })
    saveWorksIndex({
      version: 1,
      activeId: index.activeId === id ? (items[0] && items[0].id) || null : index.activeId,
      items: items,
    })
    libraryMenuId = null
    renderLibrary()
  }

  function renderLibrary() {
    var body = document.getElementById('works-body')
    if (!body) return
    var index = loadWorksIndex()
    body.textContent = ''
    var add = document.createElement('button')
    add.type = 'button'
    add.className = 'work-new'
    add.innerHTML = '<span class="work-new-mark">+</span><span>新建角色</span>'
    add.addEventListener('click', makeNewWork)
    body.appendChild(add)
    index.items.forEach(function (item) {
      var card = document.createElement('article')
      card.className = 'work-card'
      var thumb = document.createElement('button')
      thumb.type = 'button'
      thumb.className = 'work-thumb'
      thumb.setAttribute('aria-label', '打开 ' + item.name)
      if (item.thumb) {
        var img = document.createElement('img')
        img.alt = ''
        img.src = item.thumb
        thumb.appendChild(img)
      } else {
        var empty = document.createElement('span')
        empty.className = 'work-thumb-empty'
        thumb.appendChild(empty)
      }
      thumb.addEventListener('click', function () { openWork(item.id) })
      var meta = document.createElement('div')
      meta.className = 'work-meta'
      var nameBtn = document.createElement('button')
      nameBtn.type = 'button'
      nameBtn.className = 'work-name'
      nameBtn.textContent = item.name
      nameBtn.addEventListener('click', function () { openWork(item.id) })
      var line = document.createElement('p')
      var kind = document.createElement('span')
      kind.textContent = item.layers ? item.layers + ' 个图层' : '还没有图层'
      var when = document.createElement('span')
      when.textContent = formatWhen(item.updatedAt)
      line.appendChild(kind)
      line.appendChild(when)
      var more = document.createElement('button')
      more.type = 'button'
      more.className = 'icon-btn work-more'
      more.setAttribute('aria-label', '更多')
      more.setAttribute('aria-expanded', libraryMenuId === item.id ? 'true' : 'false')
      more.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>'
      more.addEventListener('click', function () {
        libraryMenuId = libraryMenuId === item.id ? null : item.id
        renderLibrary()
      })
      meta.appendChild(nameBtn)
      meta.appendChild(line)
      meta.appendChild(more)
      if (libraryMenuId === item.id) {
        var pop = document.createElement('div')
        pop.className = 'work-pop'
        pop.setAttribute('role', 'menu')
        var dup = document.createElement('button')
        dup.type = 'button'
        dup.setAttribute('role', 'menuitem')
        dup.textContent = '复制'
        dup.addEventListener('click', function () { duplicateOpen(item.id) })
        var del = document.createElement('button')
        del.type = 'button'
        del.setAttribute('role', 'menuitem')
        del.textContent = '删除'
        del.addEventListener('click', function () { deleteListed(item.id) })
        pop.appendChild(dup)
        pop.appendChild(del)
        meta.appendChild(pop)
      }
      card.appendChild(thumb)
      card.appendChild(meta)
      body.appendChild(card)
    })
  }

  var libNew = document.getElementById('btn-lib-new')
  if (libNew) libNew.addEventListener('click', makeNewWork)
  var libHelp = document.getElementById('btn-lib-help')
  var helpBtn = document.getElementById('btn-help')
  if (libHelp && helpBtn) {
    libHelp.addEventListener('click', function () {
      helpBtn.click()
    })
  }
  var toLib = document.getElementById('btn-to-library')
  if (toLib) toLib.addEventListener('click', showLibrary)

  ensureSelection()
  renderAll()
  setStep(hasActor() ? 'play' : 'import')
  showLibrary()
  window.addEventListener('resize', function () {
    if (actor) actor.resize()
    drawGuide()
    layoutTip()
  })
  window.addEventListener('pagehide', destroyActor)
  window.PocketActor2DStudio = {
    getState: function () {
      return state
    },
    refresh: function () {
      saveState()
      renderAll()
      refreshPreview()
    },
    persist: function () {
      saveState()
      if (!lastBundle) return
      if (state.params) lastBundle.params = JSON.parse(JSON.stringify(state.params))
      if (state.expressions) lastBundle.expressions = JSON.parse(JSON.stringify(state.expressions))
      if (state.physics) lastBundle.physics = JSON.parse(JSON.stringify(state.physics))
      if (state.lip) lastBundle.lip = JSON.parse(JSON.stringify(state.lip))
      if (state.deformers) lastBundle.deformers = JSON.parse(JSON.stringify(state.deformers))
      if (state.motions) lastBundle.motions = JSON.parse(JSON.stringify(state.motions))
    },
    makeSlider: makeSlider,
    snapshot: function () {
      var pose = actor && actor.getPose ? actor.getPose() : null
      var params = {}
      if (actor && actor.listParams) {
        actor.listParams().forEach(function (pid) {
          params[pid] = actor.getParam(pid)
        })
      } else if (pose && pose.params) {
        params = pose.params
      }
      var deformers = {}
      if (faceEdit && faceEdit.deformerId && faceEdit.points) {
        deformers[faceEdit.deformerId] = {
          points: faceEdit.points.map(function (p) {
            return [p[0], p[1]]
          }),
        }
      }
      return {
        bones: pose && pose.bones ? pose.bones : {},
        params: params,
        deformers: deformers,
      }
    },
    layoutTip: layoutTip,
    actor: function () {
      return actor
    },
    setFaceEdit: function (next) {
      faceEdit = next
      if (next && next.active && actor) {
        actor.stopMotion()
        if (actor.setLookAtEnabled) actor.setLookAtEnabled(false)
      }
      syncGuideEdit()
      drawGuide()
    },
    getFaceEdit: function () {
      return faceEdit
    },
  }
})()
