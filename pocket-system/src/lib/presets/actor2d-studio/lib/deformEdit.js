;(function (global) {
  function deformersOf(state) {
    if (!state.deformers) state.deformers = []
    return state.deformers
  }

  function addDeformer(state, spec) {
    var list = deformersOf(state)
    var id = (spec && spec.id) || 'deform'
    var name = id
    var n = 2
    while (list.some(function (d) { return d.id === name })) {
      name = id + '_' + n
      n += 1
    }
    list.push({
      id: name,
      type: (spec && spec.type) || 'warp',
      cols: spec && spec.cols != null ? spec.cols : 1,
      rows: spec && spec.rows != null ? spec.rows : 1,
      points: (spec && spec.points) || [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ],
      center: (spec && spec.center) || [0, 0],
      angle: spec && spec.angle != null ? spec.angle : 0,
      targets: (spec && spec.targets) || [],
    })
    return name
  }

  function removeDeformer(state, id) {
    state.deformers = deformersOf(state).filter(function (d) {
      return d.id !== id
    })
  }

  function setClip(state, partId, maskId) {
    if (!state.parts) return
    for (var i = 0; i < state.parts.length; i++) {
      if (state.parts[i].id === partId) {
        if (!maskId) delete state.parts[i].clip
        else state.parts[i].clip = { mask: maskId }
        return state.parts[i]
      }
    }
    throw new Error('没有这个部件')
  }

  function setFreeMesh(state, partId, mesh) {
    if (!state.parts) return
    for (var i = 0; i < state.parts.length; i++) {
      if (state.parts[i].id === partId) {
        state.parts[i].mesh = mesh
        if (mesh && mesh.verts) state.parts[i].mesh.enabled = true
        return state.parts[i]
      }
    }
    throw new Error('没有这个部件')
  }

  function list(state) {
    return deformersOf(state).map(function (d) {
      return d.id
    })
  }

  function identityPoints() {
    return [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]
  }

  function copyPoints(pts) {
    return (pts || identityPoints()).map(function (p) {
      return [p[0], p[1]]
    })
  }

  function seedLookX(sign) {
    if (sign < 0) {
      return [
        [-0.02, 0.03],
        [0.78, 0.05],
        [0, 1],
        [1, 1],
      ]
    }
    return [
      [0.22, 0.05],
      [1.02, 0.03],
      [0, 1],
      [1, 1],
    ]
  }

  function seedLookY(sign) {
    if (sign < 0) {
      return [
        [0.04, 0.16],
        [0.96, 0.16],
        [0, 1],
        [1, 1],
      ]
    }
    return [
      [0.02, -0.1],
      [0.98, -0.1],
      [0, 1],
      [1, 1],
    ]
  }

  function seedNod() {
    return [
      [0.05, 0.18],
      [0.95, 0.18],
      [0.01, 1.02],
      [0.99, 1.02],
    ]
  }

  function seedMouthOpen() {
    return [
      [0, 0],
      [1, 0],
      [-0.06, 1.14],
      [1.06, 1.14],
    ]
  }

  function get(state, id) {
    var list = deformersOf(state)
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i]
    }
    return null
  }

  function setPoints(state, id, points) {
    var d = get(state, id)
    if (!d) throw new Error('没有这个变形器')
    d.points = copyPoints(points)
    return d
  }

  function setTargets(state, id, targets) {
    var d = get(state, id)
    if (!d) throw new Error('没有这个变形器')
    d.targets = (targets || []).slice()
    return d
  }

  function setType(state, id, type) {
    var d = get(state, id)
    if (!d) throw new Error('没有这个变形器')
    d.type = type === 'rotate' ? 'rotate' : 'warp'
    return d
  }

  function facePart(state) {
    var parts = (state && state.parts) || []
    var i
    for (i = 0; i < parts.length; i++) {
      var part = parts[i]
      if (part.bone === 'head' || part.id === 'head' || part.id === 'face') return part
    }
    return parts[0] || null
  }

  function ensureFaceMesh(state) {
    var Pack = global.PocketActor2DPack
    var part = facePart(state)
    if (!part || !Pack) return null
    Pack.ensurePartMesh(part)
    var cols = Math.max(4, part.mesh.cols | 0)
    var rows = Math.max(4, part.mesh.rows | 0)
    if (cols !== (part.mesh.cols | 0) || rows !== (part.mesh.rows | 0)) {
      Pack.setMeshSize(part, cols, rows)
    }
    Pack.setMeshEnabled(part, true)
    return part
  }

  function ensureFaceWarp(state) {
    var part = ensureFaceMesh(state)
    if (!part) return ''
    var list = deformersOf(state)
    var i
    for (i = 0; i < list.length; i++) {
      var d = list[i]
      if (d.id !== 'face') continue
      var targets = d.targets || d.parts || []
      if (targets.indexOf(part.id) < 0) d.targets = targets.concat([part.id])
      d.type = 'warp'
      d.cols = 1
      d.rows = 1
      if (!d.points || d.points.length !== 4) d.points = identityPoints()
      return d.id
    }
    return addDeformer(state, {
      id: 'face',
      type: 'warp',
      cols: 1,
      rows: 1,
      points: identityPoints(),
      targets: [part.id],
    })
  }

  global.PocketActor2DDeformEdit = {
    addDeformer: addDeformer,
    removeDeformer: removeDeformer,
    setClip: setClip,
    setFreeMesh: setFreeMesh,
    setPoints: setPoints,
    setTargets: setTargets,
    setType: setType,
    get: get,
    list: list,
    facePart: facePart,
    ensureFaceWarp: ensureFaceWarp,
    identityPoints: identityPoints,
    copyPoints: copyPoints,
    seedLookX: seedLookX,
    seedLookY: seedLookY,
    seedNod: seedNod,
    seedMouthOpen: seedMouthOpen,
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
