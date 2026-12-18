/**
 * Sepzok platform example: sepzok.listPreview (app-list one-line summary)
 * Source of truth for Agent tool read_platform_example id=list-preview
 * Runtime: RunView + Studio preview inject when appId is set. No grant needed.
 *
 * Manage-list subtitle and home-grid long-press preview prefer this local summary; fall back to description only if missing.
 * Do not stuff runtime data (ledger, last row) into set_meta / description (it ships and exports).
 * Push plain text only — no HTML / rich text.
 */
function hasListPreview() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.listPreview &&
    typeof sepzok.listPreview.set === 'function'
  )
}

/**
 * @param {string} text
 * @param {number} [at]
 */
async function publishHomeLine(text, at) {
  var line = String(text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (!line) {
    if (hasListPreview()) await sepzok.listPreview.clear()
    return null
  }
  if (!hasListPreview()) {
    // Skip when preview is not injected; do not change description
    return null
  }
  return sepzok.listPreview.set({ text: line, at: at })
}

async function clearHomeLine() {
  if (!hasListPreview()) return
  await sepzok.listPreview.clear()
}

// Ledger: if there is a latest row, push "Meal · -28.00 · lunch noodles"; clear the ledger then clear.
// publishHomeLine('Meal · -28.00 · lunch noodles', row.at)
void publishHomeLine
void clearHomeLine
