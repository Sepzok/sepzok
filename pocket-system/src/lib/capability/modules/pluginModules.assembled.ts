import type { ComponentType } from 'react'
import { capabilityOn, onDeviceEnginesOn, playerBootOn } from '../query.ts'
import type { EnginePanelProps } from '../contributions.ts'
import { PLUGIN_CAPABILITY_ROWS } from './pluginCapabilityRows.assembled.ts'
import { ONDEVICE_PACK_SETTINGS } from './ondevicePackSettings.generated.ts'
import { ONDEVICE_MODEL_SETTINGS } from '../../llm/ondevice/catalog.generated.ts'
import { OcrEnginePanel } from '../../../../plugins/ondevice-engine-ort/web/enginePanel.ts'
import { DetectEnginePanel } from '../../../../plugins/ondevice-engine-ort/web/detectEnginePanel.ts'
import { ImageEnginePanel } from '../../../../plugins/ondevice-engine-sdcpp/web/enginePanel.ts'
import type { CapabilityModule } from './types.ts'

const PACK_SLOT_SETTINGS_PANEL = {
  image: ImageEnginePanel,
  ocr: OcrEnginePanel,
  detect: DetectEnginePanel,
} as const satisfies Record<
  'image' | 'ocr' | 'detect',
  ComponentType<EnginePanelProps>
>

export type PluginCapabilityModuleRow = {
  id: string
  slot: CapabilityModule['slot']
  titleKey: string
  install: CapabilityModule['install']
  packId?: string
  dependsOnPackIds?: readonly string[]
  capability: string
  whenOnDeviceSettings?: boolean
  settingsPanel?: ComponentType<EnginePanelProps>
}

export function pluginCapabilityModuleVisible(
  row: PluginCapabilityModuleRow,
  _env?: ImportMetaEnv,
): boolean {
  if (!capabilityOn(row.capability)) return false
  if (
    row.whenOnDeviceSettings &&
    !(onDeviceEnginesOn() && !playerBootOn())
  ) {
    return false
  }
  return true
}

function toModule(row: PluginCapabilityModuleRow): CapabilityModule {
  const settingsPanel =
    row.settingsPanel ??
    (row.slot === 'image' ||
    row.slot === 'ocr' ||
    row.slot === 'detect'
      ? PACK_SLOT_SETTINGS_PANEL[row.slot]
      : undefined)
  return {
    id: row.id,
    slot: row.slot,
    titleKey: row.titleKey,
    install: row.install,
    packId: row.packId,
    source: 'official',
    dependsOnPackIds: row.dependsOnPackIds ? [...row.dependsOnPackIds] : undefined,
    visible: () => pluginCapabilityModuleVisible(row),
    ...(settingsPanel ? { settingsPanel } : {}),
  }
}

export const PLUGIN_CAPABILITY_MODULES: CapabilityModule[] = [
  ...PLUGIN_CAPABILITY_ROWS,
  ...ONDEVICE_MODEL_SETTINGS,
  ...ONDEVICE_PACK_SETTINGS,
].map((row) => toModule(row))
