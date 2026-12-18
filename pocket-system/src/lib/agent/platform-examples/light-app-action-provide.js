/**
 * Sepzok platform example: expose light-app actions others can invoke
 * Source of truth for Agent tool read_platform_example id=light-app-action-provide
 * Runtime: RunView + Studio preview inject sepzok.quickAction when the app has an id.
 *
 * Studio Agent (not app JS):
 *   update_create_plan({ provideActions: true, items: [{ label: '暴露记一笔给其它应用调用' }] })
 *   set_meta({
 *     quickActions: [
 *       { id: 'write', label: '记一笔', description: '写一条记录' },
 *     ],
 *   })
 * Host copies the 「可供调用」 chip from provideActions. Typed user text is judged
 * the same way — do not skip the plan item.
 *
 * consume() shape: { id: string, arguments?: { text?: string } } | null
 * Missing bridge → skip; do not invent a silent worker.
 *
 * 要让别的应用「问」本应用拿数据（对方 invoke 能拿回结果）：不用 quickActions，
 * 声明一个带 handler 的输入口（须同时 set_meta packageKey）：
 *   set_meta({
 *     packageKey: 'ledger.spend',
 *     ports: [{
 *       id: 'week-total', direction: 'input', payloadType: 'data',
 *       mimeType: 'application/json', label: '本周已记',
 *       handler: 'ports/weekTotal.js',
 *     }],
 *   })
 *   write_file ports/weekTotal.js — 经典脚本 handlePort(payload)，返回 { type, ... }。
 * handler 由宿主在隐藏沙箱里跑，本应用不必打开；只能读本应用 localStorage，
 * 没有 DOM，没有 sepzok.*。返回的 mimeType 必须与端口声明一致，不要返回 null。
 * 提供方只负责回答；调用方写法见 read_platform_example id=light-app-action-invoke。
 */
function hasQuickAction() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.quickAction &&
    typeof sepzok.quickAction.consume === 'function'
  )
}

async function consumeProvidedAction() {
  if (!hasQuickAction()) return null
  try {
    return await sepzok.quickAction.consume()
  } catch (err) {
    console.warn('quickAction consume failed', err)
    return null
  }
}

async function applyProvidedAction() {
  var pending = await consumeProvidedAction()
  if (!pending || !pending.id) return
  var text =
    pending.arguments && typeof pending.arguments.text === 'string'
      ? pending.arguments.text
      : ''
  if (pending.id === 'write') {
    var el = document.querySelector('#compose')
    if (el && text) el.value = text
    if (el) el.focus()
  }
}

document.addEventListener('DOMContentLoaded', function () {
  applyProvidedAction()
})

// ports/weekTotal.js — runs in the host sandbox, not in the page
function handlePort() {
  var rows = []
  try {
    rows = JSON.parse(localStorage.getItem('ledger.entries') || '[]')
  } catch (err) {
    rows = []
  }
  var since = Date.now() - 7 * 24 * 3600 * 1000
  var total = 0
  var count = 0
  for (var i = 0; i < rows.length; i++) {
    if (rows[i] && rows[i].at >= since) {
      total += Number(rows[i].amount) || 0
      count += 1
    }
  }
  return {
    type: 'data',
    mimeType: 'application/json',
    json: { total: total, count: count },
  }
}
void handlePort
