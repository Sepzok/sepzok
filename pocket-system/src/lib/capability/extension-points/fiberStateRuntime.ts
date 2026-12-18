import { getFiber } from '../fiber.ts'
import type { RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readFiberState(
  _ctx: RuntimeFieldContext,
): (id: string) => string | undefined {
  return (id) => getFiber(id)?.state
}
