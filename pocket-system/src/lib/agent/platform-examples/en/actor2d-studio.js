/**
 * Sepzok platform example: 2D Actor studio
 * Source of truth for Agent tool read_platform_example id=actor2d-studio
 *
 * Official template actor2d-studio: layered PNG → rig bones → grid / free mesh →
 * motion / param / expression / physics / lip / deform → export .p2a.json
 * meshLevel is none until a part enables mesh; then stateToBundle emits meshLevel=grid + part.mesh.
 * part.cutout clips Level A draw and Level B grid triangles; paintMeshWeights skips verts outside.
 * Runtime preview: PocketActor2DPack.stateToBundle(state) → PocketActor2D.create({ canvas, model: bundle })
 * Built-in starter: PocketActor2DAnimeBreath.getBundle() → PocketActor2DPack.bundleToState(...)
 * Make modules: PocketActor2DMotionEdit / ParamEdit / ExpressionEdit / PhysicsEdit / LipEdit / DeformEdit
 */
function exportStudioBundle(studioState) {
  if (typeof PocketActor2DPack === 'undefined') {
    throw new Error('Missing PocketActor2DPack (lib/p2aPack.js)')
  }
  return PocketActor2DPack.stateToBundle(studioState)
}

function loadAnimeBreathStarter() {
  if (typeof PocketActor2DAnimeBreath === 'undefined') {
    throw new Error('Missing lib/actor2dAnimeBreath.js')
  }
  if (typeof PocketActor2DPack === 'undefined') {
    throw new Error('Missing PocketActor2DPack (lib/p2aPack.js)')
  }
  return PocketActor2DPack.bundleToState(PocketActor2DAnimeBreath.getBundle())
}

function paintPartWeights(part, brushBoneId, nx, ny, brushSize) {
  if (typeof PocketActor2DPack === 'undefined') {
    throw new Error('Missing PocketActor2DPack (lib/p2aPack.js)')
  }
  PocketActor2DPack.paintMeshWeights(part, brushBoneId, nx, ny, brushSize, 1)
}

function setHeadCutout(part) {
  if (typeof PocketActor2DPack === 'undefined') {
    throw new Error('Missing PocketActor2DPack (lib/p2aPack.js)')
  }
  part.cutout = PocketActor2DPack.normalizeCutout([
    [0.28, 0.08],
    [0.72, 0.08],
    [0.86, 0.42],
    [0.72, 0.92],
    [0.28, 0.92],
    [0.14, 0.42],
  ])
}

function addLoopingMotion(studioState, motionId) {
  if (typeof PocketActor2DMotionEdit === 'undefined') {
    throw new Error('Missing PocketActor2DMotionEdit')
  }
  return PocketActor2DMotionEdit.add(studioState, {
    id: motionId || 'wave',
    duration: 1,
    loop: true,
  })
}

function captureExpression(studioState, id, paramValues) {
  if (typeof PocketActor2DExpressionEdit === 'undefined') {
    throw new Error('Missing PocketActor2DExpressionEdit')
  }
  var name = PocketActor2DExpressionEdit.add(studioState, { id: id || 'grin', params: paramValues || {} })
  PocketActor2DExpressionEdit.capture(studioState, name, paramValues || {})
  return name
}

function setVisemeTargets(studioState, visemeId, paramValues) {
  if (typeof PocketActor2DLipEdit === 'undefined') {
    throw new Error('Missing PocketActor2DLipEdit')
  }
  return PocketActor2DLipEdit.setViseme(studioState, visemeId || 'phonemeAh', paramValues || {})
}

function wirePhysicsGroup(studioState, spec) {
  if (typeof PocketActor2DPhysicsEdit === 'undefined') {
    throw new Error('Missing PocketActor2DPhysicsEdit')
  }
  var id = PocketActor2DPhysicsEdit.addGroup(studioState, { id: (spec && spec.id) || 'chain' })
  PocketActor2DPhysicsEdit.setGroup(studioState, id, {
    input: (spec && spec.input) || { param: '' },
    output: (spec && spec.output) || { bone: '', prop: 'rotation' },
  })
  return id
}

void exportStudioBundle
void loadAnimeBreathStarter
void paintPartWeights
void setHeadCutout
void addLoopingMotion
void captureExpression
void setVisemeTargets
void wirePhysicsGroup
