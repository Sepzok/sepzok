/**
 * Sepzok platform example: expose light-app actions others can invoke
 * Source of truth for Agent tool read_platform_example id=light-app-action-provide
 * Runtime: RunView + Studio preview inject sepzok.quickAction when the app has an id.
 *
 * Studio Agent (not app JS):
 *   update_create_plan({ provideActions: true, items: [{ label: 'Expose write so other apps can invoke it' }] })
 *   set_meta({
 *     quickActions: [
 *       { id: 'write', label: 'Log an entry', description: 'Write a record' },
 *     ],
 *   })
 * Host copies the Callable chip from provideActions. Typed user text is judged
 * the same way — do not skip the plan item.
 *
 * consume() shape: { id: string, arguments?: { text?: string } } | null
 * Missing bridge → skip; do not invent a silent worker.
 *
 * To let other apps ask this app for data (their invoke gets the result back):
 * skip quickActions and declare an input port with a handler (set_meta
 * packageKey is required alongside):
 *   set_meta({
 *     packageKey: 'ledger.spend',
 *     ports: [{
 *       id: 'week-total', direction: 'input', payloadType: 'data',
 *       mimeType: 'application/json', label: 'This week logged',
 *       handler: 'ports/weekTotal.js',
 *     }],
 *   })
 *   write_file ports/weekTotal.js — classic script handlePort(payload) returning { type, ... }.
 * The host runs the handler in a hidden sandbox, so this app need not be open.
 * It can read this app's localStorage only: no DOM, no sepzok.*. The returned
 * mimeType must match the port declaration; never return null.
 * The provider only answers; for the caller side read_platform_example id=light-app-action-invoke.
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
