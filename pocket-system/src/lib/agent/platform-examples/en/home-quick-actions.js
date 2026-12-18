/**
 * Sepzok platform example: home-list quick actions
 * Source of truth for Agent tool read_platform_example id=home-quick-actions
 * Runtime: RunView + Studio preview inject sepzok.quickAction when appId is set. No grant needed.
 *
 * Studio Agent (not app JS):
 *   set_meta({
 *     quickActions: [
 *       { id: 'new-note', label: 'Write a note', description: 'Open and write a note' },
 *       { id: 'search', label: 'Search' },
 *     ],
 *   })
 * Clear: set_meta({ quickActions: null })
 *
 * Home-grid long-press and the manage list show these actions for this app.
 * Choosing one opens this app; consume once at launch { id, arguments? }. A normal open consumes null.
 * Studio open may include arguments.text. id: lowercase slug; label: short plain text;
 * description is optional for the model; max 6 items. No HTML.
 */
function hasQuickAction() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.quickAction &&
    typeof sepzok.quickAction.consume === 'function'
  )
}

/**
 * Call once on startup (RunView). consume() is one-shot.
 * Shape: { id: string, arguments?: object } | null
 */
async function consumeHomeQuickAction() {
  if (!hasQuickAction()) return null
  try {
    return await sepzok.quickAction.consume()
  } catch (err) {
    console.warn('quickAction consume failed', err)
    return null
  }
}

async function applyHomeQuickAction() {
  var pending = await consumeHomeQuickAction()
  if (!pending || !pending.id) return
  if (pending.id === 'new-note') {
    var el = document.querySelector('#compose')
    if (el) el.focus()
  }
}

document.addEventListener('DOMContentLoaded', function () {
  applyHomeQuickAction()
})
