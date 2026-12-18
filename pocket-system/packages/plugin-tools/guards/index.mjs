/**
 * Plugin guards invoked from check.mjs. New guards stay in this directory.
 */
import { centralRegistryReport, planCentralLower } from './central-registry.mjs'
import { kernelMentionReport } from './kernel-mentions.mjs'
import { layoutHasState, planLayoutLower } from './layout-has.mjs'
import { pluginWebSizeReport } from './plugin-web-size.mjs'
import { commitCountLower } from './ratchet.mjs'
import { externalImportErrors } from './external-imports.mjs'
import { speechPackSourceErrors } from './speech-pack-source.mjs'
import { regionDefaultErrors } from './region-defaults.mjs'

/**
 * @param {{ openRoot: string, assemblyRoot?: string }} roots
 * @returns {string[]}
 */
export function guardErrors(roots) {
  const reports = [
    kernelMentionReport(roots),
    centralRegistryReport(roots),
    layoutHasState(roots.openRoot),
    pluginWebSizeReport(roots),
  ]
  /** @type {string[]} */
  const errors = []
  for (const report of reports) {
    for (const hint of report.hints) console.log(`plugin ratchet: ${hint}`)
    errors.push(...report.errors)
  }
  errors.push(...speechPackSourceErrors(roots.openRoot))
  errors.push(...regionDefaultErrors(roots.openRoot))
  errors.push(...externalImportErrors(roots))
  return errors
}

/**
 * @param {{ openRoot: string, assemblyRoot?: string }} roots
 */
export function lowerGuardBaselines(roots) {
  const plans = [
    planCentralLower(roots),
    planLayoutLower(roots),
  ]
  if (plans.every((plan) => plan.ok)) {
    for (const plan of plans) commitCountLower(plan.path, plan)
  }
  return plans
}
