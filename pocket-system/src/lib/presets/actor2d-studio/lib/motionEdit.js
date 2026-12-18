;(function (global) {
  function motionsOf(state) {
    if (!state.motions) state.motions = {}
    return state.motions
  }

  function add(state, spec) {
    var id = (spec && spec.id) || 'motion'
    var used = motionsOf(state)
    var name = id
    var n = 2
    while (used[name]) {
      name = id + '_' + n
      n += 1
    }
    used[name] = {
      format: 'pocket-2d-motion',
      version: 1,
      label: (spec && spec.label) || name,
      duration: spec && spec.duration != null ? spec.duration : 1,
      loop: !!(spec && spec.loop),
      tracks: (spec && spec.tracks) || [],
    }
    return name
  }

  function remove(state, id) {
    delete motionsOf(state)[id]
    if (state.tapRole === id) state.tapRole = ''
  }

  function setMeta(state, id, meta) {
    var motion = motionsOf(state)[id]
    if (!motion) throw new Error('没有这个动作')
    if (meta.duration != null) motion.duration = meta.duration
    if (meta.loop != null) motion.loop = !!meta.loop
    if (meta.label != null) motion.label = meta.label
    return motion
  }

  function setKey(state, motionId, track, time, value) {
    var motion = motionsOf(state)[motionId]
    if (!motion) throw new Error('没有这个动作')
    if (!motion.tracks) motion.tracks = []
    var found = null
    for (var i = 0; i < motion.tracks.length; i++) {
      var tr = motion.tracks[i]
      if (tr.target === track.target && tr.id === track.id && (tr.prop || '') === (track.prop || '')) {
        found = tr
        break
      }
    }
    if (!found) {
      found = { target: track.target, id: track.id, keys: [] }
      if (track.prop) found.prop = track.prop
      motion.tracks.push(found)
    }
    var keys = found.keys
    for (var k = 0; k < keys.length; k++) {
      if (Math.abs(keys[k][0] - time) < 1e-6) {
        keys[k][1] = value
        return found
      }
    }
    keys.push([time, value])
    keys.sort(function (a, b) {
      return a[0] - b[0]
    })
    return found
  }

  function capturePose(state, motionId, time, snapshot) {
    var bones = (snapshot && snapshot.bones) || {}
    Object.keys(bones).forEach(function (id) {
      var b = bones[id]
      if (b.x != null) setKey(state, motionId, { target: 'bone', id: id, prop: 'x' }, time, b.x)
      if (b.y != null) setKey(state, motionId, { target: 'bone', id: id, prop: 'y' }, time, b.y)
      if (b.rotation != null) {
        setKey(state, motionId, { target: 'bone', id: id, prop: 'rotation.z' }, time, b.rotation)
      }
    })
    var params = (snapshot && snapshot.params) || {}
    Object.keys(params).forEach(function (id) {
      setKey(state, motionId, { target: 'param', id: id }, time, params[id])
    })
  }

  function list(state) {
    return Object.keys(motionsOf(state))
  }

  global.PocketActor2DMotionEdit = {
    add: add,
    remove: remove,
    setMeta: setMeta,
    setKey: setKey,
    capturePose: capturePose,
    list: list,
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
