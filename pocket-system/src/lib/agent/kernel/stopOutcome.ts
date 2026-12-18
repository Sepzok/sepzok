import { t } from '../../i18n/runtime.ts'
import {
  finalizeFinishedWorkspace,
  finishGatesAllow,
} from '../tools/execute/gateTools.ts'
import type { WorkspaceState } from '../tools/types.ts'

export type StopOutcome = {
  endReason: 'finished' | 'incomplete'
  summary: string
}

/**
 * Decide how a loop stop (repeated error, empty-write streak) ends the round.
 * Pure: no workspace mutation.
 * - Edited this run and finish gates pass → finished, with the fixed host
 *   usable-app notice. The model's last text is never used: a stop can land
 *   mid-work, so that text is often a progress remark, not a final summary.
 * - Otherwise → incomplete, with the original stop text.
 */
export function resolveStopOutcome(
  workspace: WorkspaceState,
  stopText: string,
): StopOutcome {
  if (workspace.mutatedThisRun === true && finishGatesAllow(workspace)) {
    return {
      endReason: 'finished',
      summary: t('studio.endCheck.stopUsable'),
    }
  }
  return { endReason: 'incomplete', summary: stopText }
}

/**
 * Apply a resolved stop outcome to the workspace. Finished exits use the same
 * final-state helper as the finish tool (plan seal, file persist, preview dispose).
 */
export function commitStopOutcome(
  workspace: WorkspaceState,
  outcome: StopOutcome,
): void {
  if (outcome.endReason === 'finished') {
    finalizeFinishedWorkspace(workspace)
  } else {
    workspace.finished = true
  }
  workspace.finishSummary = outcome.summary
}
