import { getBuiltinConstraintPack } from '../agent/constraints/active.ts'
import { OFFICIAL_HARNESS_PACKS } from '../agent/harnessPacks/official.ts'
import { getBuiltinAssetKitCatalog } from '../assetKits/active.ts'
import { HOST_PLUGINS } from '../capability/hostPlugins.ts'
import { CAPABILITY_PACKAGES } from '../capability/packages/catalog.ts'
import { OFFICIAL_TEMPLATES } from '../officialTemplates/catalog.ts'
import { checkExtContract } from './check.ts'
import {
  projectAssetKitCatalog,
  projectAssetKitModule,
  projectCapabilityPackage,
  projectConstraintPack,
  projectHostPlugin,
  projectOfficialTemplate,
  projectStudioHarness,
} from './project.ts'
import type { ExtCheckResult, ExtContractRow, ExtDiagnostic } from './types.ts'

export function officialExtContractRows(): ExtContractRow[] {
  const rows: ExtContractRow[] = []
  for (const plugin of HOST_PLUGINS) {
    rows.push(projectHostPlugin(plugin))
  }

  for (const template of OFFICIAL_TEMPLATES) {
    if (template.kind === 'app') rows.push(projectOfficialTemplate(template))
  }

  const catalog = getBuiltinAssetKitCatalog()
  rows.push(projectAssetKitCatalog(catalog))
  for (const module of catalog.modules) {
    if (!module.builtin) rows.push(projectAssetKitModule(catalog, module))
  }

  rows.push(projectConstraintPack(getBuiltinConstraintPack()))
  for (const pack of Object.values(OFFICIAL_HARNESS_PACKS)) {
    if (pack) rows.push(projectStudioHarness(pack))
  }

  for (const cap of CAPABILITY_PACKAGES) {
    rows.push(projectCapabilityPackage(cap))
  }

  return rows
}

export function checkOfficialExtensibility(): ExtCheckResult & {
  rows: ExtContractRow[]
} {
  const rows = officialExtContractRows()
  const errors: ExtDiagnostic[] = []
  const warnings: ExtDiagnostic[] = []
  for (const row of rows) {
    const result = checkExtContract(row, { official: true, siblings: rows })
    errors.push(...result.errors)
    warnings.push(...result.warnings)
  }
  return { rows, errors, warnings }
}
