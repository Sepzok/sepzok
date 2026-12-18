;(function (global) {
  function paramsOf(state) {
    if (!state.params) state.params = {}
    return state.params
  }

  function add(state, spec) {
    var id = (spec && spec.id) || 'param'
    var used = paramsOf(state)
    var name = id
    var n = 2
    while (used[name]) {
      name = id + '_' + n
      n += 1
    }
    used[name] = {
      min: spec && spec.min != null ? spec.min : 0,
      max: spec && spec.max != null ? spec.max : 1,
      default: spec && spec.default != null ? spec.default : 0,
      role: (spec && spec.role) || '',
      bind: (spec && spec.bind) || [],
      keyforms: (spec && spec.keyforms) || [],
    }
    return name
  }

  function remove(state, id) {
    delete paramsOf(state)[id]
  }

  function setMeta(state, id, meta) {
    var def = paramsOf(state)[id]
    if (!def) throw new Error('没有这个参数')
    ;['min', 'max', 'default', 'role'].forEach(function (k) {
      if (meta[k] !== undefined) def[k] = meta[k]
    })
    if (meta.bind) def.bind = meta.bind
    return def
  }

  function setKeyform(state, paramId, keyform) {
    var def = paramsOf(state)[paramId]
    if (!def) throw new Error('没有这个参数')
    if (!def.keyforms) def.keyforms = []
    var value = keyform.value
    for (var i = 0; i < def.keyforms.length; i++) {
      if (def.keyforms[i].value === value) {
        def.keyforms[i] = keyform
        return def
      }
    }
    def.keyforms.push(keyform)
    def.keyforms.sort(function (a, b) {
      return a.value - b.value
    })
    return def
  }

  function copyPoints(pts) {
    return (pts || []).map(function (p) {
      return [p[0], p[1]]
    })
  }

  function captureKeyform(state, paramId, value, snapshot) {
    var kf = { value: value, bones: {}, verts: {}, deformers: {} }
    var deltas = (snapshot && snapshot.boneDeltas) || {}
    Object.keys(deltas).forEach(function (id) {
      var b = deltas[id]
      if (!b) return
      kf.bones[id] = {}
      if (b.x != null) kf.bones[id].x = b.x
      if (b.y != null) kf.bones[id].y = b.y
      if (b.rotation != null) kf.bones[id].rotation = b.rotation
    })
    var verts = (snapshot && snapshot.verts) || {}
    Object.keys(verts).forEach(function (partId) {
      kf.verts[partId] = verts[partId]
    })
    var defs = (snapshot && snapshot.deformers) || {}
    Object.keys(defs).forEach(function (did) {
      var pts = defs[did] && defs[did].points
      if (pts && pts.length) kf.deformers[did] = { points: copyPoints(pts) }
    })
    return setKeyform(state, paramId, kf)
  }

  function removeKeyform(state, paramId, value) {
    var def = paramsOf(state)[paramId]
    if (!def) throw new Error('没有这个参数')
    def.keyforms = (def.keyforms || []).filter(function (row) {
      return row.value !== value
    })
    return def
  }

  function ensureMouth(state) {
    var Deform = global.PocketActor2DDeformEdit
    if (!Deform || !state) return null
    var existing = paramByRole(state, 'mouth')
    var did = Deform.ensureFaceWarp(state)
    if (!did) return null
    if (!existing) {
      existing = add(state, {
        id: 'mouthOpen',
        min: 0,
        max: 1,
        default: 0,
        role: 'mouth',
        bind: [],
      })
    }
    var def = paramsOf(state)[existing]
    if (!hasDeformerKeyforms(def)) {
      def.bind = []
      def.keyforms = [
        deformerKeyform(def.min != null ? def.min : 0, did, Deform.identityPoints()),
        deformerKeyform(def.max != null ? def.max : 1, did, Deform.seedMouthOpen()),
      ]
    }
    return { deformerId: did, mouth: existing }
  }

  function list(state) {
    return Object.keys(paramsOf(state))
  }

  function paramByRole(state, role) {
    var params = paramsOf(state)
    var id
    for (id in params) {
      if (params[id] && params[id].role === role) return id
    }
    return ''
  }

  function hasDeformerKeyforms(def) {
    var kfs = (def && def.keyforms) || []
    var i
    for (i = 0; i < kfs.length; i++) {
      if (kfs[i] && kfs[i].deformers) return true
    }
    return false
  }

  function deformerKeyform(value, deformerId, points) {
    var row = { value: value, bones: {}, verts: {}, deformers: {} }
    row.deformers[deformerId] = { points: points }
    return row
  }

  function rewriteTapToNod(state, nodId) {
    if (!state.motions) state.motions = {}
    var tap = state.motions.tap
    if (!tap) {
      state.motions.tap = {
        format: 'pocket-2d-motion',
        version: 1,
        duration: 0.8,
        loop: false,
        tracks: [],
      }
      tap = state.motions.tap
    }
    tap.duration = 0.8
    tap.tracks = [
      { target: 'param', id: nodId, keys: [[0, 0], [0.22, 1], [0.8, 0]] },
    ]
    state.tapRole = 'tap'
  }

  function ensureLookAndNod(state, opts) {
    var Deform = global.PocketActor2DDeformEdit
    if (!Deform || !state) return null
    var wantLook = !!(opts && opts.look)
    var wantNod = !!(opts && opts.nod)
    if (!wantLook && !wantNod) return null
    var did = Deform.ensureFaceWarp(state)
    if (!did) return null
    var out = { deformerId: did, lookX: '', lookY: '', nod: '' }
    if (wantLook) {
      var lookXId = paramByRole(state, 'lookX')
      if (!lookXId) {
        lookXId = add(state, {
          id: 'AngleX',
          min: -30,
          max: 30,
          default: 0,
          role: 'lookX',
          bind: [],
        })
      } else {
        var lookXDef = paramsOf(state)[lookXId]
        setMeta(state, lookXId, {
          min: Math.min(lookXDef.min != null ? lookXDef.min : 0, -30),
          max: Math.max(lookXDef.max != null ? lookXDef.max : 0, 30),
          bind: [],
        })
      }
      var lookX = paramsOf(state)[lookXId]
      if (!hasDeformerKeyforms(lookX)) {
        lookX.bind = []
        lookX.keyforms = [
          deformerKeyform(lookX.min, did, Deform.seedLookX(-1)),
          deformerKeyform(lookX.default != null ? lookX.default : 0, did, Deform.identityPoints()),
          deformerKeyform(lookX.max, did, Deform.seedLookX(1)),
        ]
      } else {
        lookX.bind = []
      }
      var lookYId = paramByRole(state, 'lookY')
      if (!lookYId) {
        lookYId = add(state, {
          id: 'AngleY',
          min: -22,
          max: 22,
          default: 0,
          role: 'lookY',
          bind: [],
        })
      } else {
        var lookYDef = paramsOf(state)[lookYId]
        setMeta(state, lookYId, {
          min: Math.min(lookYDef.min != null ? lookYDef.min : 0, -22),
          max: Math.max(lookYDef.max != null ? lookYDef.max : 0, 22),
          bind: [],
        })
      }
      var lookY = paramsOf(state)[lookYId]
      if (!hasDeformerKeyforms(lookY)) {
        lookY.bind = []
        lookY.keyforms = [
          deformerKeyform(lookY.min, did, Deform.seedLookY(-1)),
          deformerKeyform(lookY.default != null ? lookY.default : 0, did, Deform.identityPoints()),
          deformerKeyform(lookY.max, did, Deform.seedLookY(1)),
        ]
      } else {
        lookY.bind = []
      }
      out.lookX = lookXId
      out.lookY = lookYId
    }
    if (wantNod) {
      var nodId = paramsOf(state).nod ? 'nod' : ''
      if (!nodId) {
        nodId = add(state, { id: 'nod', min: 0, max: 1, default: 0, bind: [] })
      }
      var nod = paramsOf(state)[nodId]
      if (!hasDeformerKeyforms(nod)) {
        nod.bind = []
        nod.keyforms = [
          deformerKeyform(0, did, Deform.identityPoints()),
          deformerKeyform(1, did, Deform.seedNod()),
        ]
      }
      rewriteTapToNod(state, nodId)
      out.nod = nodId
    }
    return out
  }

  global.PocketActor2DParamEdit = {
    add: add,
    remove: remove,
    setMeta: setMeta,
    setKeyform: setKeyform,
    captureKeyform: captureKeyform,
    removeKeyform: removeKeyform,
    list: list,
    paramByRole: paramByRole,
    ensureLookAndNod: ensureLookAndNod,
    ensureMouth: ensureMouth,
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
