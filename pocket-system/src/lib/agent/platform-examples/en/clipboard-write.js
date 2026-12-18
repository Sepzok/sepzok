/**
 * Sepzok platform example: sepzok.clipboard.write
 * Source of truth for Agent tool read_platform_example id=clipboard-write
 * Runtime bridge: src/lib/runtime/clipboardBridge.ts (injected when the app calls sepzok.clipboard; write does not ask)
 *
 * Sandbox iframe navigator.clipboard often no-ops. Copy via the host bridge.
 * Installed Android writes the system clipboard. Desktop uses navigator.clipboard
 * and throws if that fails — do not probe SepzokAndroid.
 */
function hasSepzokClipboard() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.clipboard &&
    typeof sepzok.clipboard.write === 'function'
  )
}

/** Call from a user gesture (copy button). */
async function copyInvite(text) {
  var value = String(text || '')
  if (hasSepzokClipboard()) {
    await sepzok.clipboard.write({ text: value })
    return
  }
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(value)
    return
  }
  throw new Error('This environment cannot copy')
}

void copyInvite
