/**
 * Sepzok platform example: consume a host-opened quick action with arguments
 * Source of truth for Agent tool read_platform_example id=app-as-capability
 * Runtime: RunView injects sepzok.quickAction. Host (Studio / home quick action) opens this
 * app after writing pending. consume() is one-shot.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     quickActions: [
 *       { id: 'write', label: 'Write a note', description: 'Write a note' },
 *     ],
 *   })
 *
 * consume() shape: { id: string, arguments?: { text?: string } } | null
 * Old apps that only read pending.id still work.
 * Missing bridge → skip; do not invent a silent worker.
 */
function hasQuickAction() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.quickAction &&
    typeof sepzok.quickAction.consume === 'function'
  )
}

async function consumeOpenedAction() {
  if (!hasQuickAction()) return null
  try {
    return await sepzok.quickAction.consume()
  } catch (err) {
    console.warn('quickAction consume failed', err)
    return null
  }
}

async function applyOpenedAction() {
  var pending = await consumeOpenedAction()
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
  applyOpenedAction()
})
