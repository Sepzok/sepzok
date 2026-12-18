/**
 * sepzap-2d-actor optional blocks (params roles, expressions, physics, lip, deformers).
 * Pack delegates here so UI sessions can keep editing p2aPack.js.
 */
;(function (global) {
  function clone(v) {
    return v == null ? v : JSON.parse(JSON.stringify(v))
  }

  function emptyExtras() {
    return {
      expressions: [],
      physics: { groups: [] },
      lip: { visemes: {} },
      deformers: [],
      tapRole: '',
    }
  }

  function firstLoopingMotion(motions) {
    if (!motions) return ''
    var names = Object.keys(motions)
    var i
    for (i = 0; i < names.length; i++) {
      if (motions[names[i]] && motions[names[i]].loop) return names[i]
    }
    return names[0] || ''
  }

  function paramsByRole(params, role) {
    var out = []
    if (!params) return out
    Object.keys(params).forEach(function (id) {
      if (params[id] && params[id].role === role) out.push(id)
    })
    return out
  }

  function attachExtras(bundle, state) {
    if (!bundle) return bundle
    if (state && state.params) bundle.params = clone(state.params)
    if (state && state.motions) bundle.motions = clone(state.motions)
    if (state && state.expressions) bundle.expressions = clone(state.expressions)
    else if (!bundle.expressions) bundle.expressions = []
    if (state && state.physics) bundle.physics = clone(state.physics)
    if (state && state.lip) bundle.lip = clone(state.lip)
    if (state && state.deformers) bundle.deformers = clone(state.deformers)
    if (state && state.tapRole) {
      if (!bundle.manifest) bundle.manifest = {}
      bundle.manifest.tapRole = state.tapRole
    }
    return bundle
  }

  function readExtras(bundle, state) {
    if (!state) return state
    if (bundle.params) state.params = clone(bundle.params)
    if (bundle.motions) state.motions = clone(bundle.motions)
    if (bundle.expressions) state.expressions = clone(bundle.expressions)
    else if (!state.expressions) state.expressions = []
    if (bundle.physics) state.physics = clone(bundle.physics)
    if (bundle.lip) state.lip = clone(bundle.lip)
    if (bundle.deformers) state.deformers = clone(bundle.deformers)
    state.tapRole = (bundle.manifest && bundle.manifest.tapRole) || bundle.tapRole || ''
    return state
  }

  function decoratePack(Pack) {
    if (!Pack || Pack._schemaDecorated) return Pack
    var origTo = Pack.stateToBundle
    var origFrom = Pack.bundleToState
    var origDefault = Pack.defaultState
    if (origTo) {
      Pack.stateToBundle = function (state) {
        return attachExtras(origTo(state), state)
      }
    }
    if (origFrom) {
      Pack.bundleToState = function (bundle) {
        return readExtras(bundle, origFrom(bundle))
      }
    }
    if (origDefault) {
      Pack.defaultState = function () {
        var state = origDefault()
        var extras = emptyExtras()
        Object.keys(extras).forEach(function (k) {
          if (state[k] == null) state[k] = extras[k]
        })
        return state
      }
    }
    Pack._schemaDecorated = true
    return Pack
  }

  global.PocketActor2DSchema = {
    emptyExtras: emptyExtras,
    attachExtras: attachExtras,
    readExtras: readExtras,
    firstLoopingMotion: firstLoopingMotion,
    paramsByRole: paramsByRole,
    decoratePack: decoratePack,
  }

  if (global.PocketActor2DPack) decoratePack(global.PocketActor2DPack)
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this)
