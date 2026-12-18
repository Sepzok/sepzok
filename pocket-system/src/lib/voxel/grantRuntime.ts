import type { RuntimeFieldContext } from '../capability/runtimeFieldContext.ts'
import { isVoxelGranted } from './grant.ts'

export function readVoxelGranted(_ctx: RuntimeFieldContext): boolean {
  return isVoxelGranted()
}
