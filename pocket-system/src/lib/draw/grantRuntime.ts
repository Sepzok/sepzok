import { isDrawGranted } from './grant.ts'
import type { RuntimeFieldContext } from '../capability/runtimeFieldContext.ts'

export function readDrawGranted(_ctx: RuntimeFieldContext): boolean {
  return isDrawGranted()
}
