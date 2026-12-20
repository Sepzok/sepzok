/**
 * Sepzok platform example: sepzok.files.save
 * Source of truth for Agent tool read_platform_example id=files-save
 * For a File or Blob use await sepzok.files.save({ name, blob }) to send chunks.
 * For a private records file use await records.files.export(file).
 * Runtime bridge: src/lib/runtime/filesBridge.ts
 * Injected when requestedCapabilities includes sepzok-files (or source uses
 * sepzok.files). RunView and Studio preview both inject.
 *
 * Call from a user gesture (Save button). One API for image / video / file.
 * Host picks the folder from MIME: image → album, video → album, else downloads.
 * Do not pass dest / where / folder. Do not add a second "save to album" button.
 * Do not probe SepzokAndroid. Share to another app is sepzok.share.send.
 *
 * dataUrl must be data:*;base64,... The injected bridge chunks to the host
 * (256KB, 64MB max). Installed app writes this phone. Desktop / preview downloads.
 * Native failure throws — do not invent a silent download fallback.
 * Do not also write the data URL into localStorage. App storage keeps short
 * records; a data URL file there is rejected.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-files',
 *     capabilities: ['files_save'],
 *     description: 'Save an image, video, or file on this device',
 *   }],
 * })
 */
function hasSepzokFiles() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.files &&
    typeof sepzok.files.save === 'function'
  )
}

function requireSepzokFiles() {
  if (!hasSepzokFiles()) {
    throw new Error('sepzok.files.save is not available here')
  }
}

/** @param {string} name @param {string} mimeType @param {string} dataUrl */
async function saveToThisPhone(name, mimeType, dataUrl) {
  requireSepzokFiles()
  return sepzok.files.save({
    name: name,
    mimeType: mimeType,
    dataUrl: dataUrl,
  })
}

async function savePickedPhoto(picked) {
  if (!picked || !picked.dataUrl) return null
  var mime = picked.mime || 'image/jpeg'
  var name = picked.name || 'photo.jpg'
  return saveToThisPhone(name, mime, picked.dataUrl)
}

void savePickedPhoto

// Start from a user action. Explain the data and purpose first. readPrivate
// requests host consent for this document. On denial, stop without writing.
// Clearing the document ends access. Ask again after reopening.
// One app-private document (12 MiB UTF-8). Await commit before showing success.
// Separate preview. Never put a photo in localStorage or the exported app.
async function updateAlbum(edit) {
  if (!window.sepzok?.files?.readPrivate) throw new Error('Update Sepzok')
  const raw = await sepzok.files.readPrivate()
  const next = edit(raw === null ? [] : JSON.parse(raw))
  if (next.length) await sepzok.files.writePrivate(JSON.stringify(next))
  else await sepzok.files.removePrivate()
}
