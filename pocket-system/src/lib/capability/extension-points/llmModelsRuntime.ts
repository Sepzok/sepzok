import type { RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readInstalledLlmModelIds(ctx: RuntimeFieldContext): string[] {
  return ctx.ondevice.installedModelIds
}
