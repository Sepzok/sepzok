/** Local flag: official cloud-cap live library already exported to a peer. */
const FLAG_KEY = 'sepzok.cloudLibraryExportedToPeer'

export function hasExportedCloudLibraryOnce(): boolean {
  try {
    return localStorage.getItem(FLAG_KEY) === '1'
  } catch {
    return false
  }
}

export function markCloudLibraryExportedOnce(): void {
  localStorage.setItem(FLAG_KEY, '1')
}

export { FLAG_KEY as CLOUD_LIBRARY_EXPORT_FLAG_KEY }
