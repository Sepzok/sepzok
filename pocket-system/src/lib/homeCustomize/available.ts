import { isHostSpaceActive } from '../capability/context.ts'
import { HOST_SPACES } from '../capability/hostPlugins.ts'

/**
 * The customization conversation is a package on the companion seats
 * (page, commands, stage). A channel without them has no such conversation,
 * so every entry asks here instead of opening a sheet that cannot render.
 */
export function isHomeCustomizeAvailable(): boolean {
  return isHostSpaceActive(HOST_SPACES.uiAgentCompanion)
}
