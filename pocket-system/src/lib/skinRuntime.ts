import type { RuntimeFieldContext } from './capability/runtimeFieldContext.ts'
import { loadSkinId } from './skin.ts'

export function readActiveSkinId(_ctx: RuntimeFieldContext): string {
  return loadSkinId()
}
