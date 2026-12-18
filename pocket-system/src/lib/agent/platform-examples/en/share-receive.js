/**
 * Sepzok platform example: sepzok.share + acceptShare
 * Source of truth for Agent tool read_platform_example id=share-receive
 * Runtime bridge: src/lib/runtime.ts (RunView only; Studio preview has no sepzok.share)
 *
 * REQUIRED before the app appears in the Android share picker:
 *   set_meta({ acceptShare: { mimeTypes: ['text/plain', 'text/*', 'image/*'] } })
 * Forbidden: mimeTypes containing bare star-slash-star (catch-all)
 * Clear with: set_meta({ acceptShare: null })
 */
function hasSepzokShare() {
  return typeof sepzok !== 'undefined' && sepzok.share
}

/**
 * Call once on startup (RunView). consume() is one-shot.
 * Shape: { mimeType, text?, url?, image?: { mimeType, dataUrl } } | null
 */
async function consumeIncomingShare() {
  if (!hasSepzokShare()) {
    // Studio preview or non-share launch — normal.
    return null
  }
  try {
    const pending = await sepzok.share.getPending()
    if (!pending) return null
    return await sepzok.share.consume()
  } catch (err) {
    console.warn('share consume failed', err)
    return null
  }
}

async function applyShareToUi() {
  const share = await consumeIncomingShare()
  if (!share) return

  if (share.text) {
    // e.g. put into a note / form field
    const el = document.querySelector('#note')
    if (el) el.value = share.text
  } else if (share.url) {
    const el = document.querySelector('#url')
    if (el) el.value = share.url
  } else if (share.image && share.image.dataUrl) {
    const img = document.querySelector('#preview')
    if (img) img.src = share.image.dataUrl
  }
}

document.addEventListener('DOMContentLoaded', () => {
  applyShareToUi()
})
