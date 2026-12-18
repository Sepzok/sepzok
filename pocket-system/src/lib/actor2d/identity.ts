/** `.p2a` / sepzap-2d-actor JSON import detection. */

export const P2A_IMPORT_EXT = '.p2a.json'
export const P2A_IMPORT_MIME = 'application/vnd.sepzap-2d-actor+json'

export function isP2aImportFile(name: string, mimeType = ''): boolean {
  const lower = name.toLowerCase()
  if (lower.endsWith(P2A_IMPORT_EXT) || lower.endsWith('.p2a')) return true
  if (mimeType === P2A_IMPORT_MIME) return true
  return false
}
