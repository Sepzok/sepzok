import { StorageManagerPanel } from '../../../src/components/StorageManagerPanel.tsx'
import type {
  SettingsPageBodyContext,
  SettingsPageBodyProps,
} from '../../../src/lib/settings/settingsPageBody.ts'
import type { OnDeviceEngineCatalogRow } from '../../../src/lib/ondevice/engineCatalog.ts'
import type { ToolSettingsPageContext } from '../../../src/lib/toolSettingsPageContext.ts'

export function renderStorageSettingsBody({ ctx }: SettingsPageBodyProps) {
  const tool = ctx as ToolSettingsPageContext
  const {
    openSettingsPage,
    onDeviceModelSettingsVisible,
    llmEngineSettingsRow,
  } = tool
  return (
    <StorageManagerPanel
      onOpenMemoryPrefs={
        onDeviceModelSettingsVisible() && llmEngineSettingsRow()
          ? () => {
              const row = llmEngineSettingsRow()
              if (row) openSettingsPage(row.openPage, { moduleId: row.id })
            }
          : undefined
      }
    />
  )
}

/** Kernel toolPages bridge until settings.page contributions own the storage route. */
export function renderStorageSettingsPage(
  ctx: Pick<
    ToolSettingsPageContext,
    'openSettingsPage' | 'onDeviceModelSettingsVisible' | 'llmEngineSettingsRow'
  >,
) {
  return renderStorageSettingsBody({
    page: 'storage',
    ctx: ctx as SettingsPageBodyContext,
  })
}

export type StorageSettingsMemoryRow = OnDeviceEngineCatalogRow | undefined