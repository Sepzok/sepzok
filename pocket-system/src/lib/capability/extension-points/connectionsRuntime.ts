import type { RuntimeFieldConnection, RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readConnections(ctx: RuntimeFieldContext): RuntimeFieldConnection[] {
  return ctx.connections
}
