/**
 * Sepzok platform example: sepzok.clipboard.read
 * Source of truth for Agent tool read_platform_example id=clipboard-read
 * Runtime bridge: src/lib/runtime/clipboardBridge.ts (injected when the app
 * calls sepzok.clipboard; a claimed IME document also injects it).
 *
 * Sandbox iframe navigator.clipboard often no-ops. Read via the host bridge.
 * The host asks before it returns clipboard text. A refusal rejects.
 * Call this from a paste button. Do not read when the page opens.
 * Installed Android reads the primary clip as plain text (Android 13+ may
 * show a system toast). Desktop uses navigator.clipboard.readText.
 * Password/PIN IME fields refuse read. Do not probe SepzokAndroid.
 */
function hasSepzokClipboardRead() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.clipboard &&
    typeof sepzok.clipboard.read === 'function'
  )
}

/** Call from a user gesture (paste button). */
async function readClipboardPlainText() {
  if (hasSepzokClipboardRead()) {
    if (sepzok.ime && typeof sepzok.ime.field === 'function') {
      var field = await sepzok.ime.field()
      if (field && field.secret) {
        throw new Error('Password fields are not available to light apps')
      }
    }
    var result = await sepzok.clipboard.read()
    return result && typeof result.text === 'string' ? result.text : ''
  }
  if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
    return navigator.clipboard.readText()
  }
  throw new Error('This environment cannot read the clipboard')
}

void readClipboardPlainText
