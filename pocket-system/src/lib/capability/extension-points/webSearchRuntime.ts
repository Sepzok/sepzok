import { resolveWebSearchEngine } from '../../webSearch/resolve.ts'
import type { RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readWebSearchEngine(
  ctx: RuntimeFieldContext,
): string {
  return resolveWebSearchEngine(ctx.settings, 'dialogue')
}
