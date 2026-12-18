import { loadHomePluginId } from '../../hostHome.ts'
import type { RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readActiveHomePluginId(_ctx: RuntimeFieldContext): string {
  return loadHomePluginId()
}
