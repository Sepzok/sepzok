import type { ReactElement } from 'react'
import type { HostContribution, OpenSettingsPage } from './capability/contributions.ts'
import type { GatewayNavSection } from '../components/GatewaySettingsPanel'
import type { HostRuntimeInput } from './capability/context.ts'
import type { OnDeviceEngineCatalogRow } from './ondevice/engineCatalog.ts'
import type { SettingsPage } from './settingsNav'
import type { ApiSettings, LlmCapabilityId } from '../types'

export interface ToolSettingsPageContext {
  t: (key: string, params?: Record<string, unknown>) => string
  runtimeInput: HostRuntimeInput
  registryRouteVisible: (id: SettingsPage) => boolean
  registryRows: (
    parent: SettingsPage,
    ids?: readonly SettingsPage[],
    details?: Partial<Record<SettingsPage, string>>,
    showPreview?: boolean,
  ) => ReactElement[]
  contributedNavRows: (
    parents: readonly SettingsPage[],
    filter?: (row: HostContribution) => boolean,
    pageIds?: ReadonlySet<SettingsPage>,
  ) => ReactElement[]
  openSettingsPage: OpenSettingsPage
  onSaved: (settings: ApiSettings) => void
  onHomeChanged?: () => void
  onGatewayNavigate: (section: GatewayNavSection) => void
  goBack: () => boolean
  setMessage: (msg: string) => void
  setError: (msg: string) => void
  showSettingsError: (msg: string) => void
  aiProviderId: string | undefined
  aiModelId: string | undefined
  aiCapabilityId: LlmCapabilityId | undefined
  moduleId: string | undefined
  speechItemId: string | undefined
  onDeviceModelId: string | undefined
  sessionInspectorId: string | undefined
  shellVersionName: string
  shellVersionFailed: boolean
  shellVersionError: string
  adsOmitted: boolean
  onDeviceModelSettingsVisible: () => boolean
  llmEngineSettingsRow: () => OnDeviceEngineCatalogRow | undefined
}
