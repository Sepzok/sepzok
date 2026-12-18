import { isHostPluginUserEnabled } from '../hostPluginPrefs.ts'
import type { RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readIsHostPluginUserEnabled(
  _ctx: RuntimeFieldContext,
): (pluginId: string) => boolean {
  return isHostPluginUserEnabled
}
