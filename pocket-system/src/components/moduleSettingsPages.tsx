import { createElement, type ReactNode } from 'react'
import type { CapabilityModule } from '../lib/capability/modules/index.ts'
import { getCapabilityModule } from '../lib/capability/modules/index.ts'
import { contributedPackById } from '../lib/ondevice/contributedPacks.ts'
import { getOnDeviceEngineCatalogRow } from '../lib/ondevice/engineCatalog.ts'
import type { SettingsPage } from '../lib/settingsNav.ts'
import { SettingsMissingNotice } from './SettingsMissingNotice.tsx'
import { EnginePackSettings } from './EnginePackSettings.tsx'
import { OnDeviceLlmPanel } from './OnDeviceLlmPanel.tsx'

export type RenderModuleSettingsParams = {
  moduleId?: string
  onNavigate: (
    page: SettingsPage,
    opts?: { speechItemId?: string; onDeviceModelId?: string; moduleId?: string },
  ) => void
  onBack: () => void
  onMessage?: (msg: string) => void
  onError: (msg: string) => void
  t: (key: string, params?: Record<string, string>) => string
}

type SettingsContext = Omit<RenderModuleSettingsParams, 'moduleId'>

function renderCapabilityModule(mod: CapabilityModule, ctx: SettingsContext): ReactNode {
  if (mod.settingsPanel) return createElement(mod.settingsPanel, ctx)

  if (contributedPackById(mod.id)?.Panel) {
    return <EnginePackSettings moduleId={mod.id} />
  }
  if (mod.slot === 'video') {
    return null
  }

  if (mod.slot === 'llm') {
    return (
      <OnDeviceLlmPanel
        section="model"
        modelId={mod.id}
        onNavigate={ctx.onNavigate}
        onBack={ctx.onBack}
        onMessage={ctx.onMessage}
        onError={ctx.onError}
      />
    )
  }

  return (
    <SettingsMissingNotice message={ctx.t('settings.modules.missing')} />
  )
}

export function renderModuleSettings(params: RenderModuleSettingsParams): ReactNode {
  const { moduleId, ...ctx } = params
  const engineRow = moduleId ? getOnDeviceEngineCatalogRow(moduleId) : undefined
  if (engineRow) return createElement(engineRow.Panel, ctx)

  const mod = moduleId ? getCapabilityModule(moduleId) : undefined
  if (!mod) {
    return (
      <SettingsMissingNotice message={ctx.t('settings.modules.missing')} />
    )
  }

  return renderCapabilityModule(mod, ctx)
}