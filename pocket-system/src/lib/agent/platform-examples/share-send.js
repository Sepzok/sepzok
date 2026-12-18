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
    throw new Error('当前环境无 sepzok.share.send')
  }
  const can = await sepzok.share.canSend()
  if (!can) {
    throw new Error('当前环境无法分享到其他应用')
  }
  return sepzok.share.send({
    text: text || undefined,
    url: url || undefined,
    title: title || '分享',
  })
}

/** Share one document/image. dataUrl must be data:*;base64,... */
async function shareFile(name, mimeType, dataUrl, text) {
  if (!hasSepzokShare()) {
    throw new Error('当前环境无 sepzok.share.send')
  }
  return sepzok.share.send({
    text: text || undefined,
    title: name,
    file: { name: name, mimeType: mimeType, dataUrl: dataUrl },
  })
}

// Example wiring:
// document.getElementById('share-btn').addEventListener('click', () => {
//   shareTextOrLink(noteEl.value, null, '我的笔记').catch((e) => alert(String(e.message || e)))
// })
