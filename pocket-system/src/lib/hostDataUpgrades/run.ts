import { reportProcessError } from '../diagnostics/reportProcessError.ts'
import { readAppliedWorkspaceId } from '../workspace/id.ts'
import {
  clearRetiredHostDataOnceFlags,
  seedHostDataUpgradeVersion,
  writeHostDataUpgradeVersion,
} from './store.ts'
import { HOST_DATA_UPGRADE_STEPS } from './steps.ts'
import { HOST_DATA_UPGRADE_VERSION } from './version.ts'

export type HostDataUpgradeResult = {
  from: number
  to: number
  ranSteps: number
  dirty: boolean
}

let chain: Promise<HostDataUpgradeResult> | null = null

function stepByTo(to: number) {
  return HOST_DATA_UPGRADE_STEPS.find((step) => step.to === to)
}

/**
 * Run host-data upgrade scripts from the stored version up to
 * HOST_DATA_UPGRADE_VERSION, in order. On step failure, stop without bumping.
 */
export async function runHostDataUpgrades(
  workspaceId: string = readAppliedWorkspaceId(),
): Promise<HostDataUpgradeResult> {
  if (chain) return chain
  chain = runHostDataUpgradesUnlocked(workspaceId).finally(() => {
    chain = null
  })
  return chain
}

async function runHostDataUpgradesUnlocked(
  workspaceId: string,
): Promise<HostDataUpgradeResult> {
  const from = seedHostDataUpgradeVersion(workspaceId)
  let current = from
  let ranSteps = 0
  let dirty = false
  try {
    for (let next = from + 1; next <= HOST_DATA_UPGRADE_VERSION; next += 1) {
      const step = stepByTo(next)
      if (!step) {
        throw new Error(`host data upgrade missing step to=${next}`)
      }
      const result = await step.up()
      if (result.dirty) dirty = true
      writeHostDataUpgradeVersion(next, workspaceId)
      current = next
      ranSteps += 1
    }
    if (current >= HOST_DATA_UPGRADE_VERSION) {
      clearRetiredHostDataOnceFlags(workspaceId)
    }
    return { from, to: current, ranSteps, dirty }
  } catch (error) {
    reportProcessError(error, {
      kind: 'host',
      tags: ['host-data-upgrade', 'run'],
    })
    return { from, to: current, ranSteps, dirty }
  }
}
