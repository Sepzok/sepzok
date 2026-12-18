;(function (global) {
  function listOf(state) {
    if (!state.expressions) state.expressions = []
    return state.expressions
  }

  function add(state, spec) {
    var id = (spec && spec.id) || 'expr'
    var list = listOf(state)
    var name = id
    var n = 2
    while (list.some(function (ex) { return ex.id === name })) {
      name = id + '_' + n
      n += 1
    }
    list.push({
      id: name,
      fade: spec && spec.fade != null ? spec.fade : 0.15,
      params: (spec && spec.params) || {},
    })
    return name
  }

  function remove(state, id) {
    state.expressions = listOf(state).filter(function (ex) {
      return ex.id !== id
    })
  }

  function setParams(state, id, params) {
    var list = listOf(state)
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        list[i].params = params || {}
        return list[i]
      }
    }
    throw new Error('没有这个表情')
  }

  function capture(state, id, paramValues) {
    return setParams(state, id, paramValues || {})
  }

  function setFade(state, id, fade) {
    var ex = get(state, id)
    if (!ex) throw new Error('没有这个表情')
    ex.fade = fade
    return ex
  }

  function list(state) {
    return listOf(state).map(function (ex) {
      return ex.id
    })
  }

  function get(state, id) {
    var rows = listOf(state)
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].id === id) return rows[i]
    }
    return null
  }

  global.PocketActor2DExpressionEdit = {
    add: add,
    remove: remove,
    setParams: setParams,
    setFade: setFade,
    capture: capture,
    get: get,
    list: list,
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
