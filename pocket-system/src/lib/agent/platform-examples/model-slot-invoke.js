/**
 * Sepzok platform example: sepzok.models.list / invoke
 * Source of truth for Agent tool read_platform_example id=model-slot-invoke
 * Runtime bridge: src/lib/runtime/modelSlotBridge.ts
 *
 * User slots are host instances of a fixed type. Do not pass a file path,
 * URL, or engine name. Missing weight stays an error.
 * Missing slot → ask the user to add it in 设置 → 语音与模型.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     requestedCapabilities: [{
 *       connectionId: 'sepzok-models',
 *       capabilities: ['invoke'],
 *       description: '用户模型槽位',
 *     }],
 *   })
 */
function hasModelSlots() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.models &&
    typeof sepzok.models.list === 'function' &&
    typeof sepzok.models.invoke === 'function'
  )
}

async function runCurrentTextSlot(text) {
  if (!hasModelSlots()) {
    throw new Error('当前没有模型槽位。请到设置 → 语音与模型添加。')
  }
  var listed = await sepzok.models.list()
  var slots = (listed && listed.slots) || []
  var current = null
  for (var i = 0; i < slots.length; i++) {
    if (slots[i].type === 'text-to-text' && slots[i].current) current = slots[i]
  }
  if (!current) {
    throw new Error('还没有文字对话槽位。请到设置 → 语音与模型添加。')
  }
  var result = await sepzok.models.invoke({
    slotId: current.id,
    input: { text: String(text || '') },
  })
  var data = (result && result.result) || result
  if (!data || !data.text) throw new Error('槽位没有返回文字')
  return data.text
}

void runCurrentTextSlot
