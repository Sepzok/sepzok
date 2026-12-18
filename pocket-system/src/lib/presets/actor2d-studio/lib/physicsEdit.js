;(function (global) {
  function groupsOf(state) {
    if (!state.physics) state.physics = { groups: [] }
    if (!state.physics.groups) state.physics.groups = []
    return state.physics.groups
  }

  function addGroup(state, spec) {
    var groups = groupsOf(state)
    var id = (spec && spec.id) || 'phys'
    var name = id
    var n = 2
    while (groups.some(function (g) { return g.id === name })) {
      name = id + '_' + n
      n += 1
    }
    groups.push({
      id: name,
      input: (spec && spec.input) || { param: '' },
      output: (spec && spec.output) || { bone: '', prop: 'rotation' },
      nodes: (spec && spec.nodes) || [
        { id: 'n0', stiffness: 8, length: 0, damping: 0.4, mass: 1 },
      ],
    })
    return name
  }

  function removeGroup(state, id) {
    state.physics.groups = groupsOf(state).filter(function (g) {
      return g.id !== id
    })
  }

  function setGroup(state, id, patch) {
    var groups = groupsOf(state)
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].id === id) {
        if (patch.input) groups[i].input = patch.input
        if (patch.output) groups[i].output = patch.output
        if (patch.nodes) groups[i].nodes = patch.nodes
        return groups[i]
      }
    }
    throw new Error('没有这个物理组')
  }

  function get(state, id) {
    var groups = groupsOf(state)
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].id === id) return groups[i]
    }
    return null
  }

  function addNode(state, id, spec) {
    var group = get(state, id)
    if (!group) throw new Error('没有这个物理组')
    if (!group.nodes) group.nodes = []
    group.nodes.push({
      id: (spec && spec.id) || 'n' + group.nodes.length,
      stiffness: spec && spec.stiffness != null ? spec.stiffness : 8,
      length: spec && spec.length != null ? spec.length : 0,
      damping: spec && spec.damping != null ? spec.damping : 0.4,
      mass: spec && spec.mass != null ? spec.mass : 1,
    })
    return group
  }

  function setNode(state, id, index, patch) {
    var group = get(state, id)
    if (!group || !group.nodes || !group.nodes[index]) throw new Error('没有这个物理节点')
    ;['stiffness', 'length', 'damping', 'mass'].forEach(function (k) {
      if (patch[k] !== undefined) group.nodes[index][k] = patch[k]
    })
    return group.nodes[index]
  }

  function list(state) {
    return groupsOf(state).map(function (g) {
      return g.id
    })
  }

  global.PocketActor2DPhysicsEdit = {
    addGroup: addGroup,
    removeGroup: removeGroup,
    setGroup: setGroup,
    addNode: addNode,
    setNode: setNode,
    get: get,
    list: list,
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
