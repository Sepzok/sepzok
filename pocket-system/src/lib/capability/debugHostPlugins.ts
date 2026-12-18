/**
 * Developer reconcile snapshot (Phase D).
 */
import {
  listAppliedHostPluginIds,
  snapshotHostSpaceStack,
  type HostRuntimeInput,
} from './context.ts'
import { computeDesiredHostPlugins } from './reconcile.ts'

export type HostPluginDebugSnapshot = {
  desired: string[]
  applied: string[]
  spaces: Record<string, string[]>
}

export function debugHostPluginSnapshot(
  input: HostRuntimeInput,
): HostPluginDebugSnapshot {
  const desired = computeDesiredHostPlugins(input)
  return {
    desired: [...desired].sort(),
    applied: listAppliedHostPluginIds(),
    spaces: snapshotHostSpaceStack(),
  }
}
