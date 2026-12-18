import { isHostSpaceActive } from '../capability/context.ts'

/** True when the illustrated help capability is registered in this runtime. */
export function isHelpDocsPluginActive(): boolean {
  return isHostSpaceActive('help.docs')
}