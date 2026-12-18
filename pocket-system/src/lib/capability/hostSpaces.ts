import type { HostPlugin } from './hostPluginTypes.ts'
export { HOST_SPACES } from './hostSpaces.generated.ts'

/** A unit injects its primary space even when `provides` is left empty on the catalog row. */
export function hostPluginProvidesSpace(plugin: HostPlugin, space: string): boolean {
  return plugin.provides.includes(space) || plugin.space === space
}
