/**
 * Sepzok platform example: sepzok.decision.systemOne
 * Source of truth for Agent tool read_platform_example id=decision-system-one
 * Runtime bridge: src/lib/runtime/decisionBridge.ts
 *
 * On-device System-1 decisions: choice, score, and yes/no. Pass state + questions once;
 * answers include confidence. No cloud and no DIY inference.
 *
 * Forbidden: rewriting decisions to sepzok.ai / cloud APIs; silent fallback when the pack is missing.
 * Missing pack → Settings → Speech and models → Multilingual decisions.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-decision',
 *       capabilities: ['systemOne'],
 *       description: 'On-device decisions',
 *     }],
 *   })
 */
function hasSepzokDecision() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.decision &&
    typeof sepzok.decision.systemOne === 'function'
  )
}

function requireDecision() {
  if (!hasSepzokDecision()) {
    throw new Error('sepzok.decision is unavailable. In the installed app, open Settings → Speech and models and download Multilingual decisions.')
  }
}

async function decideChoice(state, instructions, options) {
  requireDecision()
  var result = await sepzok.decision.systemOne({
    state: state,
    questions: {
      q1: {
        type: 'choice',
        instructions: instructions,
        criteria: options,
      },
    },
  })
  var data = (result && result.result) || result
  var answers = (data && data.answers) || {}
  return answers.q1 || null
}

async function decideScore(state, instructions, levels) {
  requireDecision()
  var result = await sepzok.decision.systemOne({
    state: state,
    questions: {
      q1: {
        type: 'score',
        instructions: instructions,
        criteria: levels,
      },
    },
  })
  var data = (result && result.result) || result
  var answers = (data && data.answers) || {}
  return answers.q1 || null
}

async function decideNoul(state, statement) {
  requireDecision()
  var result = await sepzok.decision.systemOne({
    state: state,
    questions: {
      q1: {
        type: 'noul',
        instructions: statement,
        criteria: {},
      },
    },
  })
  var data = (result && result.result) || result
  var answers = (data && data.answers) || {}
  return answers.q1 || null
}

void decideChoice
void decideScore
void decideNoul
