;(function (global) {
  function tableOf(state) {
    if (!state.lip) state.lip = { visemes: {} }
    if (!state.lip.visemes) state.lip.visemes = {}
    return state.lip.visemes
  }

  function setViseme(state, id, params) {
    if (!id) throw new Error('口型名不能为空')
    tableOf(state)[id] = params || {}
    return id
  }

  function removeViseme(state, id) {
    delete tableOf(state)[id]
  }

  function setVisemeParam(state, id, paramId, value) {
    if (!id || !paramId) throw new Error('口型名不能为空')
    var row = tableOf(state)[id]
    if (!row) row = tableOf(state)[id] = {}
    row[paramId] = value
    return id
  }

  function get(state, id) {
    return tableOf(state)[id] || null
  }

  function list(state) {
    return Object.keys(tableOf(state))
  }

  global.PocketActor2DLipEdit = {
    setViseme: setViseme,
    setVisemeParam: setVisemeParam,
    removeViseme: removeViseme,
    get: get,
    list: list,
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
