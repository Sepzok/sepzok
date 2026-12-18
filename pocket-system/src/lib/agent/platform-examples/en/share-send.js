/**
 * Sepzok platform example: sepzok.share.send (outbound unified exit)
 * Source of truth for Agent tool read_platform_example id=share-send
 * Runtime bridge: src/lib/runtime.ts (RunView only; Studio preview has no sepzok.share)
 *
 * Call from a user gesture (button click). Single payload: text/url and/or one file.
 * File ~4MB max. Returns { ok, mode: 'android'|'web'|'clipboard'|'download' }.
 */
function hasSepzokShare() {
  return typeof sepzok !== 'undefined' && sepzok.share
}

/** Prefer a button click handler. */
async function shareTextOrLink(text, url, title) {
  if (!hasSepzokShare()) {
    throw new Error('sepzok.share.send is not available here')
  }
  const can = await sepzok.share.canSend()
  if (!can) {
    throw new Error('This environment cannot share to other apps')
  }
  return sepzok.share.send({
    text: text || undefined,
    url: url || undefined,
    title: title || 'Share',
  })
}

/** Share one document/image. dataUrl must be data:*;base64,... */
async function shareFile(name, mimeType, dataUrl, text) {
  if (!hasSepzokShare()) {
    throw new Error('sepzok.share.send is not available here')
  }
  return sepzok.share.send({
    text: text || undefined,
    title: name,
    file: { name: name, mimeType: mimeType, dataUrl: dataUrl },
  })
}

// Example wiring:
// document.getElementById('share-btn').addEventListener('click', () => {
//   shareTextOrLink(noteEl.value, null, 'My note').catch((e) => alert(String(e.message || e)))
// })
