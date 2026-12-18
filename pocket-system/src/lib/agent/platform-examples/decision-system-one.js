/**
 * Sepzok platform example: sepzok.decision.systemOne
 * Source of truth for Agent tool read_platform_example id=decision-system-one
 * Runtime bridge: src/lib/runtime/decisionBridge.ts
 *
 * 本机 System-1 决策：选择题、打分、是否判断。一次传入 state + questions，
 * 返回带 confidence 的答案。不走云端、不自造推理。
 *
 * 禁止：把决策改成 sepzok.ai / 云端 API；缺包时静默降级。
 * 缺模型去 设置 → 语音与模型 下载「多语言决策」。
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-decision',
 *       capabilities: ['systemOne'],
 *       description: '本机决策',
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
    throw new Error('当前无 sepzok.decision。请到设置 → 语音与模型下载多语言决策。')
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
