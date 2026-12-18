/**
 * Sepzok platform example: 2D Actor runtime
 * Source of truth for Agent tool read_platform_example id=actor2d-starter
 *
 * Self-hosted bone rig — NOT Cubism / Live2D / .moc3.
 * ensure_asset_module({ id: 'actor2d-core' }) → lib/actor2dCore.js → PocketActor2D.
 * HTML order: three.min.js → actor2dSample.js → actor2dAnimeBreath.js → actor2dCore.js → main.js
 * Samples: demo.anime.breath · demo.hero · demo.hero.grid
 * Pose: PocketActor2D.evaluate(bundle, input) or PocketActor2DPose.evaluate (no canvas).
 * Default loop: actor.firstLoopingMotion(). Look-at: params with role lookX/lookY.
 * Overlay: setExpression / setViseme / applySpeech. Physics: tickPhysics(steps) or evaluate physicsSteps.
 * Speech: mapSpeechToViseme(bundle, text); optional bindSpeech if sepzok.speech.listen exists.
 */
function mountActor2d(canvasEl, modelId) {
  if (typeof THREE === 'undefined') {
    throw new Error('Need lib/three.min.js')
  }
  if (typeof PocketActor2D === 'undefined') {
    throw new Error('Missing PocketActor2D: ensure_asset_module({ id: "actor2d-core" })')
  }
  var actor = PocketActor2D.create({
    canvas: canvasEl,
    model: modelId || 'demo.anime.breath',
  })
  return actor.ready.then(function () {
    var loopName = actor.firstLoopingMotion()
    if (loopName) actor.playMotion(loopName)
    var exprs = actor.listExpressions()
    if (exprs[0]) actor.setExpression(exprs[0])
    var visemes = actor.listVisemes()
    if (visemes[0]) actor.setViseme(visemes[0])
    return actor
  })
}

function applyHeardText(actor, text) {
  if (!actor || typeof actor.applySpeech !== 'function') return ''
  return actor.applySpeech(text)
}

function evaluatePose(bundle, input) {
  if (typeof PocketActor2D !== 'undefined' && PocketActor2D.evaluate) {
    return PocketActor2D.evaluate(bundle, input || {})
  }
  if (typeof PocketActor2DPose === 'undefined') {
    throw new Error('Missing PocketActor2DPose')
  }
  return PocketActor2DPose.evaluate(bundle, input || {})
}

void mountActor2d
void evaluatePose
void applyHeardText
