import { onDeviceLocalToolsEnabled } from '../distribution/mode.ts'
import {
  listRegisteredOnDeviceEngines,
  type EnginePanelProps,
  type ListedOnDeviceEngine,
  type OnDeviceEngineModality,
} from '../capability/contributions.ts'
import type { SettingsPage } from '../settingsNav.ts'
import type { ComponentType } from 'react'

export type OnDeviceEngineCatalogRow = {
  id: string
  modality: OnDeviceEngineModality
  titleKey: string
  installedKey: string
  removeConfirmKey: string
  openPage: SettingsPage
  Panel: ComponentType<EnginePanelProps>
  afterRemove?: () => void
}

export function listOnDeviceEngineCatalog(): OnDeviceEngineCatalogRow[] {
  if (!onDeviceLocalToolsEnabled()) return []
  return listRegisteredOnDeviceEngines().map(toCatalogRow)
}

export function getOnDeviceEngineCatalogRow(
  packId: string,
): OnDeviceEngineCatalogRow | undefined {
  const id = packId.trim()
  const row = listRegisteredOnDeviceEngines().find((engine) => engine.id === id)
  return row ? toCatalogRow(row) : undefined
}

function toCatalogRow(row: ListedOnDeviceEngine): OnDeviceEngineCatalogRow {
  return {
    id: row.id,
    modality: row.modality,
    titleKey: row.titleKey,
    installedKey: row.installedKey,
    removeConfirmKey: row.removeConfirmKey,
    openPage: row.openPage,
    Panel: row.Panel,
    afterRemove: row.afterRemove,
  }
}
