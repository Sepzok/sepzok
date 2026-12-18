/**
 * Which composer entries a package can actually honour.
 * A mark that only opens a "set this up" sheet is not worth a permanent slot.
 */
import { capabilityOn } from '../capability/query.ts'

/**
 * Photo / album: picked through the host file plugin. Without file-import the
 * system picker never opens, so the plus stays off the row.
 */
export function mediaEntryOn(): boolean {
  return (
    capabilityOn('fileImport.external') || capabilityOn('fileImport.systemOpen')
  )
}
