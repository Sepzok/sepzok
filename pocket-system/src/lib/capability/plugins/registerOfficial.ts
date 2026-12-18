import type { HomePresetId } from '../../../types.ts'
import { getBackendSessionToken } from '../../cloud/backendSessions.ts'
import { resolveBackendApiBase } from '../../cloud/serviceProfile.ts'
import { addCloudFnBackendSource } from '../cloudFnBackends.ts'
import { hostUnitBundled } from '../hostPluginBundle.ts'
import { HOST_PLUGIN_UNITS } from '../hostPlugins.assembled.ts'
import { HOST_CONTRIBUTION_REGISTRARS } from '../hostRegistrars.generated.ts'
import { registerCatalogHostPlugin } from '../hostUnitRegistration.ts'

let officialRegistered = false
let cloudOfficialBackendListed = false

function ensureCloudOfficialBackendListed(): void {
  if (cloudOfficialBackendListed || !hostUnitBundled('cloud-official')) return
  cloudOfficialBackendListed = true
  addCloudFnBackendSource('cloud-official', () => ({
    id: 'cloud-official',
    label: 'cloud-official',
    kind: 'official',
    apiBase: resolveBackendApiBase('cloud-official'),
    signedIn: Boolean(getBackendSessionToken('cloud-official')),
  }))
}

export function registerOfficialHostPlugins(): void {
  if (officialRegistered) return
  officialRegistered = true
  ensureCloudOfficialBackendListed()
  for (const unit of HOST_PLUGIN_UNITS) {
    registerCatalogHostPlugin(unit.plugin, unit.registration)
  }
  for (const register of HOST_CONTRIBUTION_REGISTRARS) register()
}

export function resetOfficialHostPluginFlagForTests(): void {
  officialRegistered = false
  cloudOfficialBackendListed = false
}

export function homePluginIdFromPreset(presetId: HomePresetId): string {
  return presetId
}

export * from './bundledContributions.ts'
